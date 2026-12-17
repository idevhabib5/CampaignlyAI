import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";
import { parseXlsxContacts } from "./xlsx-contacts";

function makeWorkbook(sheet: string, sharedStrings?: string) {
  const files: Record<string, Uint8Array> = {
    "xl/workbook.xml": strToU8('<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Customers" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": strToU8(sheet),
  };
  if (sharedStrings) files["xl/sharedStrings.xml"] = strToU8(sharedStrings);
  return zipSync(files);
}

describe("Excel contact import", () => {
  it("reads names, international numbers, optional email, and reports invalid rows", () => {
    const workbook = makeWorkbook('<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Phone</t></is></c><c r="C1" t="inlineStr"><is><t>Email</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Ada Lovelace</t></is></c><c r="B2" t="inlineStr"><is><t>+92 (300) 123-4567</t></is></c><c r="C2" t="inlineStr"><is><t>ada@example.com</t></is></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Missing phone</t></is></c><c r="B3" t="inlineStr"><is><t>03001234567</t></is></c></row></sheetData></worksheet>');
    const result = parseXlsxContacts(workbook);
    assert.deepEqual(result.rows, [{ name: "Ada Lovelace", phone: "+923001234567", email: "ada@example.com" }]);
    assert.match(result.errors[0], /Row 3/);
  });

  it("reads shared string cells and rejects malformed archives", () => {
    const shared = '<sst><si><t>Name</t></si><si><t>Phone</t></si><si><t>Mina</t></si><si><t>12025550123</t></si></sst>';
    const workbook = makeWorkbook('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row></sheetData></worksheet>', shared);
    assert.deepEqual(parseXlsxContacts(workbook).rows, [{ name: "Mina", phone: "+12025550123" }]);
    assert.throws(() => parseXlsxContacts(strToU8("not a workbook")), /valid \.xlsx workbook/);
  });
});
