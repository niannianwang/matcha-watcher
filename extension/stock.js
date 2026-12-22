const TEAS = {
  "1g36020c1": "Kiwami Choan", "1141020c1": "Unkaku", "1161020c1": "Wako", "1111020c1": "Tenju",
  "1121020c1": "Choan", "1131020c1": "Eiju", "1151020c1": "Kinrin", "1171020c1": "Yugen",
  "1181040c1": "Chigi no Shiro", "1191040c1": "Isuzu", "11a1040c1": "Aoarashi",
};

// Reads one product page. inStock is true, false, or null when the row does not say.
function readStock(html) {
  if (/register and login<\/a>\s*to shop/i.test(html)) return { loggedOut: true, sizes: [] };
  const rows = html.split(/<div class="product-form-row[\s"]/).slice(1);
  const sizes = rows.map((row, i) => {
    if (i === rows.length - 1) row = row.split(/class="(?:purchase-note|optional-info|product-labelings)/)[0];
    const field = name => row.match(new RegExp(`pa-${name}"[^>]*><dt>[^<]*</dt><dd>([^<]*)`))?.[1].trim();
    const buttons = (row.match(/<(?:button|input)\b[^>]*>/gi) || []).filter(b => /add.to.cart/i.test(b));
    let inStock = null;
    if (/out.of.stock/i.test(row)) inStock = false;
    else if (buttons.length) inStock = buttons.some(b => !/\bdisabled\b/i.test(b.replace(/aria-disabled="false"/i, "")));
    return { sku: field("sku") || `row ${i + 1}`, size: field("size") || `size ${i + 1}`, inStock };
  });
  return { loggedOut: false, sizes };
}
