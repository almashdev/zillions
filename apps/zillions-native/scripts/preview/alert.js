// The phone's own question box in the web preview: the browser's box, so a test walk can answer it.
export default class Alert {
  static alert(title, message, buttons = []) {
    const words = [title, message].filter(Boolean).join('\n'), no = buttons.find((b) => b.style === 'cancel'), yes = buttons.findLast((b) => b !== no);
    if (!no) { window.alert(words); yes?.onPress?.(); } else if (window.confirm(words)) yes?.onPress?.(); else no.onPress?.();
  }
}
