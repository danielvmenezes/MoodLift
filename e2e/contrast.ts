import type { Page } from "@playwright/test";

function luminance([r, g, b]: number[]) {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

export function contrast(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Brightest pixel of an element with its contents hidden: the worst case for legibility.
export async function brightestPixel(page: Page, testId: string) {
  const card = page.getByTestId(testId);
  await page.addStyleTag({ content: `[data-testid=${testId}] * { visibility: hidden !important; }` });
  const png = await card.screenshot({ animations: "disabled" });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    // Skip the rounded corners / rim.
    const inset = 40;
    const { data } = ctx.getImageData(inset, inset, img.width - inset * 2, img.height - inset * 2);
    let best = [0, 0, 0];
    let bestSum = -1;
    for (let i = 0; i < data.length; i += 4) {
      const sum = data[i] + data[i + 1] + data[i + 2];
      if (sum > bestSum) {
        bestSum = sum;
        best = [data[i], data[i + 1], data[i + 2]];
      }
    }
    return best;
  }, png.toString("base64"));
}
