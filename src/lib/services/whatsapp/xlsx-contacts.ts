import { unzipSync } from "fflate";
import { parseDocument } from "htmlparser2";
import { normalizeImportedPhone } from "./campaign-utils";

const MAX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
const MAX_ENTRY_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 500;

type XmlNode = {
  type: string;
  name?: string;
  data?: string;
  attribs?: Record<string, string>;
  children?: XmlNode[];
};

export type ImportedContactRow = { name: string; phone: string; email?: string };

function preflightZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const searchStart = Math.max(0, bytes.length - 22 - 65535);
  let endRecord = -1;
  for (let offset = bytes.length - 22; offset >= searchStart; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) { endRecord = offset; break; }
  }
  if (endRecord < 0) throw new Error("This is not a valid .xlsx workbook.");
  if (view.getUint16(endRecord + 4, true) !== 0 || view.getUint16(endRecord + 6, true) !== 0) {
    throw new Error("Multi-disk Excel archives are not supported.");
  }

  const entryCount = view.getUint16(endRecord + 10, true);
  let offset = view.getUint32(endRecord + 16, true);
  let totalUncompressed = 0;
  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("This Excel archive is malformed.");
    const uncompressedSize = view.getUint32(offset + 24, true);
    if (uncompressedSize === 0xffffffff) throw new Error("ZIP64 workbooks are not supported.");
    if (uncompressedSize > MAX_ENTRY_BYTES) throw new Error("A workbook part is too large to import.");
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) throw new Error("Excel workbook expands beyond the allowed 20 MB.");
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    offset += 46 + nameLength + extraLength + commentLength;
  }
}

function childElements(node: XmlNode, name: string): XmlNode[] {
  return (node.children || []).filter((child) => child.type === "tag" && child.name === name);
}

function firstChild(node: XmlNode, name: string) {
  return childElements(node, name)[0] || null;
}

function textContent(node: XmlNode | null): string {
  if (!node) return "";
  return (node.children || []).map((child) => child.type === "text" ? child.data || "" : child.type === "tag" ? textContent(child) : "").join("");
}

function allTextNodes(node: XmlNode): string[] {
  const values: string[] = [];
  for (const child of node.children || []) {
    if (child.type === "tag") {
      if (child.name === "t") values.push(textContent(child));
      else values.push(...allTextNodes(child));
    }
  }
  return values;
}

function decodeXml(bytes: Uint8Array | undefined, partName: string) {
  if (!bytes) throw new Error(`Workbook is missing ${partName}.`);
  return parseDocument(new TextDecoder().decode(bytes), { xmlMode: true, decodeEntities: true }) as unknown as XmlNode;
}

function columnFromCellReference(reference: string) {
  const letters = reference.match(/^[A-Z]+/i)?.[0].toUpperCase();
  if (!letters) return 0;
  let column = 0;
  for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
  return column;
}

function resolveSheetPath(target: string) {
  const path = target.replaceAll("\\", "/");
  const resolved = path.startsWith("/") ? path.slice(1) : `xl/${path}`;
  if (resolved.split("/").some((part) => part === "..")) throw new Error("Workbook sheet path is invalid.");
  return resolved;
}

export function parseXlsxContacts(bytes: Uint8Array): { rows: ImportedContactRow[]; errors: string[] } {
  try {
    preflightZip(bytes);
    const archive = unzipSync(bytes);
    const workbookDocument = decodeXml(archive["xl/workbook.xml"], "xl/workbook.xml");
    const workbook = firstChild(workbookDocument, "workbook");
    const sheets = workbook && firstChild(workbook, "sheets");
    const sheetRef = sheets && firstChild(sheets, "sheet");
    const relationshipId = sheetRef?.attribs?.["r:id"];
    if (!relationshipId) throw new Error("The workbook has no readable worksheet.");

    const relationshipsDocument = decodeXml(archive["xl/_rels/workbook.xml.rels"], "workbook relationships");
    const relationships = firstChild(relationshipsDocument, "Relationships");
    const relationship = relationships && childElements(relationships, "Relationship").find((item) => item.attribs?.Id === relationshipId);
    if (!relationship?.attribs?.Target) throw new Error("The first worksheet could not be found.");
    const sheetPath = resolveSheetPath(relationship.attribs.Target);
    const sheetDocument = decodeXml(archive[sheetPath], "the first worksheet");
    const sheet = firstChild(sheetDocument, "worksheet");
    if (!sheet) throw new Error("The first worksheet is malformed.");
    const sharedStringsDocument = archive["xl/sharedStrings.xml"]
      ? decodeXml(archive["xl/sharedStrings.xml"], "shared strings")
      : null;
    const sharedStringsRoot = sharedStringsDocument && firstChild(sharedStringsDocument, "sst");
    const sharedStrings = sharedStringsRoot
      ? childElements(sharedStringsRoot, "si").map((item) => allTextNodes(item).join(""))
      : [];
    const rows = childElements(firstChild(sheet, "sheetData") || sheet, "row");
    if (rows.length < 2) throw new Error("The workbook needs a header row and at least one contact.");
    if (rows.length - 1 > MAX_ROWS) throw new Error(`Upload no more than ${MAX_ROWS} contacts at a time.`);

    const rowValues = rows.map((row) => {
      const values = new Map<number, string>();
      for (const cell of childElements(row, "c")) {
        const column = columnFromCellReference(cell.attribs?.r || "");
        const raw = textContent(firstChild(cell, "v")).trim();
        const type = cell.attribs?.t || "";
        let value = raw;
        if (type === "s") value = sharedStrings[Number(raw)] || "";
        else if (type === "inlineStr") value = allTextNodes(firstChild(cell, "is") || cell).join("");
        if (column) values.set(column, value.trim());
      }
      return values;
    });

    const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
    const headers = new Map<string, number>();
    for (const [column, value] of rowValues[0]) headers.set(headerKey(value), column);
    const nameColumn = headers.get("name") ?? headers.get("customername") ?? headers.get("fullname");
    const phoneColumn = headers.get("phone") ?? headers.get("mobile") ?? headers.get("mobilenumber") ?? headers.get("whatsapp") ?? headers.get("whatsappnumber") ?? headers.get("phonenumber");
    const emailColumn = headers.get("email") ?? headers.get("emailaddress");
    if (!nameColumn || !phoneColumn) throw new Error("Add columns named Name and Phone (with country code). Email is optional.");

    const contacts: ImportedContactRow[] = [];
    const errors: string[] = [];
    for (let index = 1; index < rowValues.length; index += 1) {
      const values = rowValues[index];
      const name = values.get(nameColumn) || "";
      const rawPhone = values.get(phoneColumn) || "";
      const phone = normalizeImportedPhone(rawPhone);
      const email = emailColumn ? values.get(emailColumn) || "" : "";
      if (!name && !rawPhone && !email) continue;
      if (!name) errors.push(`Row ${index + 1}: name is required.`);
      else if (!phone) errors.push(`Row ${index + 1}: enter a phone number with country code (8–15 digits).`);
      else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push(`Row ${index + 1}: email address is not valid.`);
      else contacts.push({ name: name.slice(0, 120), phone, ...(email ? { email: email.slice(0, 254) } : {}) });
    }
    if (!contacts.length) throw new Error(errors[0] || "No valid contacts found in the workbook.");
    return { rows: contacts, errors };
  } catch (error) {
    if (error instanceof Error && /^(This|Multi-disk|ZIP64|A workbook|Excel workbook|Workbook|The workbook|Upload|Add columns|No valid)/.test(error.message)) throw error;
    throw new Error("Could not read this Excel workbook. Save it as .xlsx and try again.");
  }
}
