export function parse(raw) {
  const t = raw.trim().replace(/[.?!]+$/, ''); let m;
  if (/\b(my (updates?|notifications?|e?mails?|inbox))\b/i.test(t) && !/^send/i.test(t)) return { type: 'updates' };
  if ((m = t.match(/^(?:please\s+)?(?:(?:make|place)\s+(?:a\s+)?)?call(?:\s+(?:to|my contact(?: named)?))?\s+(.+)$/i))) {
    return { type: 'call', who: m[1].trim().replace(/^(?:contact\s+)?(?:named\s+)?/i, '').trim() };
  }
  if ((m = t.match(/^(?:please )?(?:send (?:an? )?)?(?:e-?mail|mail) (?:to )?(.+?) (?:saying|that says|message) (.+)$/i))) return { type: 'mail', who: m[1], body: m[2] };
  if (/^(send|e-?mail|mail)\b/i.test(t)) return { type: 'mailhelp' };
  if (/^(who|why|how|when|where|what|can you|tell me)\b/i.test(t) && !/what (am i|is this)/i.test(t)) return { type: 'question', q: t };
  if (/^(?:please )?(?:open|show|enter) (?:the )?(?:mechanical )?workspace$/i.test(t) || /^(?:please )?(?:add|place|create) (?:a |an )?(?:gear|shaft|bearing|motor|pulley)$/i.test(t) || /^(?:please )?(?:start|run|stop|pause) (?:the )?(?:machine|simulation|test)$/i.test(t) || /^(?:please )?(?:set|change) (?:the )?(?:gear )?speed to \\d+(?:\\.\\d+)? ?rpm$/i.test(t) || /^(?:please )?(?:set|change) (?:the )?rpm to \\d+(?:\\.\\d+)?$/i.test(t)) return null;
  if (/skeleton|anatomy|human|blue|red|orb|sphere|particle|bigger|larger|enlarge|smaller|shrink|rotate|spin|turn|reset|cent(er|re)|explain|what (am i|is this)/i.test(t)) return null;
  return t ? { type: 'question', q: t } : null;
}
