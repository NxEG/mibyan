/* فحص دخان: منطق التحليل والتنسيق — بدون DOM. */
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../app.js', 'utf8');
function grab(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('missing ' + name);
  let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
  throw new Error('unbalanced ' + name);
}
const code = [grab('toArabicDigits'), grab('normDigits'), grab('fmt'), grab('ar'), grab('parse')].join('\n');
const sandbox = {};
new Function('exports', code + '\nexports.parse=parse;exports.fmt=fmt;exports.normDigits=normDigits;exports.ar=ar;')(sandbox);
const { parse, fmt, normDigits } = sandbox;

function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('FAIL', msg, a, b); process.exit(1); } }

eq(normDigits('١٢٣'), '123', 'أرقام هندية');
eq(fmt(1234), '١٢٣٤', 'تنسيق عربي');
eq(fmt(12.5), '١٢٫٥'.replace('٫', '.'), 'كسر');
eq(parse('يناير, ١٢٠\nفبراير, ٩٥').rows.map(r => r.v), [120, 95], 'صفوف');
eq(parse('أ, ١٠\nأ, ٥').rows.length, 1, 'تجميع المكرر');
eq(parse('أ, ١٠\nأ, ٥').rows[0].v, 15, 'جمع المكرر');
eq(parse('').errors.length > 0, true, 'مدخلات فاضية = خطأ');
eq(parse('سطر بلا رقم').errors.length > 0, true, 'سطر بلا رقم = خطأ');
console.log('OK: ٨ فحوص');
