export function parse(raw) {
  const t = raw.trim().replace(/[.?!]+$/, ''); let m;
  if (/\b(my (updates?|notifications?|e?mails?|inbox))\b/i.test(t) && !/^send/i.test(t)) return { type: 'updates' };
  if ((m = t.match(/^(?:please\s+)?(?:(?:make|place)\s+(?:a\s+)?)?call(?:\s+(?:to|my contact(?: named)?))?\s+(.+)$/i))) {
    return { type: 'call', who: m[1].trim().replace(/^(?:contact\s+)?(?:named\s+)?/i, '').trim() };
  }
  if ((m = t.match(/^(?:please )?(?:send (?:an? )?)?(?:e-?mail|mail) (?:to )?(.+?) (?:saying|that says|message) (.+)$/i))) return { type: 'mail', who: m[1], body: m[2] };
  if (/^(send|e-?mail|mail)\b/i.test(t)) return { type: 'mailhelp' };
  // Mechanical commands belong to the local 3D workspace, never Gemini.
  if (/\\b(?:open|show|enter|launch|switch to|go to)\\b.*\\b(?:workspace|mechanical lab|machine workspace)\\b/i.test(t) ||
      /\\b(?:workspace|mechanical lab)\\b.*\\b(?:open|show|enter)\\b/i.test(t) ||
      /\\b(?:add|place|create|insert)\\s+(?:(?:a|an|the|new)\\s+)*(?:gear|gears|shaft|shafts|bearing|bearings|motor|motors|pulley|pulleys)\\b/i.test(t) ||
      /\\b(?:start|run|begin|launch|stop|pause)\\s+(?:the\\s+)?(?:machine|simulation|test|gears?)\\b/i.test(t) ||
      /\\b(?:set|change)\\s+(?:the\\s+)?(?:gear\\s+)?speed\\s+to\\s+\\d+(?:\\.\\d+)?\\s*rpm\\b/i.test(t) ||
      /\\b(?:set|change)\\s+(?:the\\s+)?rpm\\s+to\\s+\\d+(?:\\.\\d+)?\\b/i.test(t)) return null;
  if (/^(who|why|how|when|where|what|can you|tell me)\\b/i.test(t) && !/what (am i|is this)/i.test(t)) return { type: 'question', q: t };
  if (/skeleton|anatomy|human|blue|red|orb|sphere|particle|bigger|larger|enlarge|smaller|shrink|rotate|spin|turn|reset|cent(er|re)|explain|what (am i|is this)/i.test(t)) return null;
  return t ? { type: 'question', q: t } : null;
}
