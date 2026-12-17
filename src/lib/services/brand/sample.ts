import type { Page } from "playwright-core";

// This function runs inside a disposable browser context. Keep it self-contained.
export function sampleDocument() {
  const samples: {
    role: string;
    value: string;
    source: string;
    weight: number;
  }[] = [];
  const logos: {
    url: string;
    label: string;
    score: number;
    inline?: string;
  }[] = [];
  const fonts: Record<string, Record<string, string>> = {},
    design: Record<string, string> = {};
  const elements = (selector: string) =>
    Array.from(document.querySelectorAll<HTMLElement>(selector)).slice(0, 350);
  const visible = (e: Element) =>
    e.getBoundingClientRect().width > 1 &&
    e.getBoundingClientRect().height > 1 &&
    getComputedStyle(e).visibility !== "hidden";
  const canvas = document.createElement("canvas").getContext("2d")!;
  function color(role: string, value: string, source: string, weight: number) {
    if (
      !value ||
      !CSS.supports("color", value) ||
      /^(transparent|currentcolor|inherit|initial|unset)$/i.test(value)
    )
      return;
    canvas.fillStyle = value;
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillRect(0, 0, 1, 1);
    const pixels = canvas.getImageData(0, 0, 1, 1).data;
    if (pixels[3] < 220) return;
    samples.push({
      role,
      value:
        "#" +
        Array.from(pixels.slice(0, 3))
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase(),
      source,
      weight,
    });
  }
  const root = getComputedStyle(document.documentElement);
  for (const key of Array.from(root)
    .filter((k) => k.startsWith("--"))
    .slice(0, 1500)) {
    const role = key
      .match(
        /(?:^|[-_])(primary|secondary|accent|background|surface|heading|body|border|link|brand)(?:[-_]color)?$/i,
      )?.[1]
      ?.toLowerCase();
    if (
      role &&
      /^--(?:(?:sqsp|palette|brand|theme|colors?|site|global|bs|wp|preset|design|ui|base|e|system)[-_])*(primary|secondary|accent|background|surface|heading|body|border|link|brand)(?:[-_]color)?$/i.test(
        key,
      )
    )
      color(
        role === "brand" ? "primary" : role,
        root.getPropertyValue(key).trim(),
        "CSS variable " + key.slice(0, 80),
        22,
      );
  }
  color(
    "primary",
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      ?.content || "",
    "theme-color",
    9,
  );
  const groups: Record<string, string> = {
    heading: "h1,h2,h3",
    body: "main p,article p,p",
    navigation: "nav a,header a",
    button:
      'button,a[class*="btn"],a[class*="button"],[role="button"],a[class*="cta"]',
    link: "main a,article a",
    surface: '[class*="card"],article,section',
    navigationBar: "header,nav,footer",
    background: "body,html",
  };
  for (const [role, sel] of Object.entries(groups)) {
    const seen = new Set<string>();
    for (const el of elements(sel).filter(visible).slice(0, 18)) {
      if (el.closest('[class*="advert"],[class*="cookie"],[role="dialog"]'))
        continue;
      const s = getComputedStyle(el);
      if (
        !fonts[role] &&
        ["heading", "body", "button", "navigation"].includes(role) &&
        el.innerText?.trim()
      ) {
        el.dataset.campaignlyFont = role;
        fonts[role] = {
          family: s.fontFamily.slice(0, 180),
          weight: s.fontWeight,
          size: s.fontSize,
          lineHeight: s.lineHeight,
          letterSpacing: s.letterSpacing,
        };
      }
      if (role === "heading") design[el.tagName + " size"] ||= s.fontSize;
      if (role === "button") {
        design.buttonRadius ||= s.borderRadius;
        design.buttonStyle ||= s.borderStyle + " " + s.borderWidth;
        design.buttonPadding ||= s.padding;
        design.buttonTransform ||= s.textTransform;
      }
      if (role === "surface") design.cardRadius ||= s.borderRadius;
      const key = s.color + s.backgroundColor + s.borderColor;
      if (seen.has(key)) continue;
      seen.add(key);
      if (["heading", "body", "button", "navigation", "link"].includes(role))
        color(
          role === "button" ? "buttonText" : role,
          s.color,
          role + " text",
          6,
        );
      const bg =
        role === "button"
          ? seen.size === 1
            ? "primary"
            : "secondary"
          : role === "navigationBar"
            ? "navigationBackground"
            : ["background", "surface"].includes(role)
              ? role
              : "surface";
      if (
        role !== "link" &&
        role !== "navigation" &&
        role !== "heading" &&
        role !== "body"
      )
        color(
          bg,
          s.backgroundColor,
          role + " background",
          role === "button" ? 10 : 5,
        );
      if (role === "button")
        color("accent", s.backgroundColor, "button background", 8);
      if (role === "link") color("accent", s.color, "link text", 5);
      if (parseFloat(s.borderWidth) > 0)
        color("border", s.borderTopColor, role + " border", 4);
      for (const v of s.backgroundImage.match(/rgba?\([^)]+\)/g) || [])
        color("accent", v, role + " gradient", 2);
    }
  }
  function add(raw: unknown, label: string, score: number, inline?: string) {
    if (
      typeof raw !== "string" ||
      !raw ||
      raw.length > 1500 ||
      /banner|advert|sponsor|partner|testimonial|carousel|hero[-_]/i.test(raw)
    )
      return;
    try {
      const url = new URL(raw, document.baseURI);
      if (url.protocol === "https:")
        logos.push({ url: url.href, label, score, inline });
    } catch {}
  }
  for (const e of elements(
    'header img,nav img,footer img,img,[class*="logo" i],[id*="logo" i],header svg,nav svg,svg[aria-label],a[href="/"] svg,header a',
  )) {
    const parent = e.closest('[class*="logo" i],[id*="logo" i],a');
    const info = [
      e.id,
      e.getAttribute("class"),
      e.getAttribute("alt"),
      e.getAttribute("aria-label"),
      parent?.className,
      parent?.id,
      e.getAttribute("src"),
    ].join(" ");
    const named = /logo|wordmark|brand[-_ ]?image/i.test(info);
    const home =
      e.closest('a[href="/"],a[rel="home"]') ||
      e.closest("a")?.href === location.origin + "/";
    const head = e.closest("header,nav,[class*='header' i],[role=banner]");
    if (
      !named &&
      !(home && head) &&
      !(
        head &&
        e.tagName === "IMG" &&
        visible(e) &&
        e.clientWidth > 75 &&
        e.clientHeight < 125
      )
    )
      continue;
    if (
      /social|cart|menu-icon|sponsor|partner|advert|facebook|instagram/i.test(
        info,
      )
    )
      continue;
    const score =
      (named ? 58 : 25) +
      (head ? 15 : 0) +
      (home ? 9 : 0) +
      (visible(e) ? 4 : 0);
    const label =
      (head ? "Header" : e.closest("footer") ? "Footer" : "Page") +
      (named ? " logo" : " home link");
    if (e instanceof HTMLImageElement) {
      for (const src of [
        e.currentSrc,
        e.getAttribute("src"),
        e.dataset.src,
        e.dataset.lazySrc,
        ...(e.srcset || "").split(",").map((v) => v.trim().split(/\s+/)[0]),
      ])
        add(src, label, score);
    }
    const bg =
      getComputedStyle(e).backgroundImage.match(/url\(["']?([^"')]+)/)?.[1];
    if (bg) add(bg, label + " background", score);
    const svg = e.matches("svg") ? e : e.querySelector("svg");
    if (
      svg &&
      visible(svg) &&
      svg.clientWidth >= 32 &&
      !svg.hasAttribute("data-brand-svg")
    ) {
      const id = String(logos.length);
      svg.setAttribute("data-brand-svg", id);
      add(location.href, label + " inline SVG", score, id);
    }
  }
  for (const el of elements('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(el.textContent || "");
      for (const obj of [].concat(data?.["@graph"] || data).slice(0, 40) as {
        logo?: string | { url: string };
      }[])
        add(
          typeof obj?.logo === "string" ? obj.logo : obj?.logo?.url,
          "Structured logo",
          84,
        );
    } catch {}
  }
  for (const el of elements(
    'meta[property="og:image"],meta[name^="twitter:image"],link[rel*="icon"]',
  )) {
    const icon = el.tagName === "LINK";
    add(
      el.getAttribute(icon ? "href" : "content"),
      icon ? "Site icon" : "Social preview",
      icon ? 15 : 19,
    );
  }
  const links = elements("a[href]")
    .map((e) => (e as HTMLAnchorElement).href)
    .filter((u) => /about|services|products|classes|contact|shop/i.test(u))
    .slice(0, 30);
  const canonical = document.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  )?.href;
  const faces = Array.from(
    new Set(
      Array.from(document.fonts)
        .filter((f) => f.status === "loaded")
        .map((f) => f.family),
    ),
  ).slice(0, 12);
  const google = performance
    .getEntriesByType("resource")
    .some((e) => /^https:\/\/fonts\.googleapis\.com/.test(e.name));
  return {
    samples,
    logos: logos.sort((a, b) => b.score - a.score).slice(0, 24),
    fonts,
    design,
    links,
    canonical,
    faces,
    google,
  };
}

export async function measuredFonts(
  page: Page,
  fonts: ReturnType<typeof sampleDocument>["fonts"],
) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument");
    for (const [role, font] of Object.entries(fonts)) {
      const { nodeId } = await session.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: '[data-campaignly-font="' + role + '"]',
      });
      if (!nodeId) continue;
      const { fonts: used } = await session.send(
        "CSS.getPlatformFontsForNode",
        { nodeId },
      );
      const actual = used.sort((a, b) => b.glyphCount - a.glyphCount)[0];
      if (!actual) continue;
      font.declared = font.family;
      font.family = actual.familyName;
      font.origin = actual.isCustomFont ? "Downloaded font" : "System font";
      const normalize = (name: string) =>
        name.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (
        !normalize(font.family).startsWith(
          normalize(font.declared.split(",")[0]),
        )
      )
        font.origin += " (substitute)";
    }
  } finally {
    await session.detach();
  }
}
