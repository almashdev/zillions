// On a slow phone a person types before React has taken over the page, and React then empties the field. This script runs first: it
// remembers what is typed into a field React does not hold yet, and types it in again once React does. Kept in memory only.
export const EARLY_TYPING_SCRIPT = `(function(){
var typed=new Map(),end=Date.now()+60000;
function held(el){for(var k in el)if(k.indexOf('__reactProps')===0)return true;return false}
document.addEventListener('input',function(e){var el=e.target;if(!el||!/^(INPUT|TEXTAREA)$/.test(el.tagName)||/^(checkbox|radio|file)$/.test(el.type))return;if(held(el))typed.delete(el);else typed.set(el,el.value)},true);
var t=setInterval(function(){typed.forEach(function(v,el){if(!el.isConnected){typed.delete(el);return}if(!held(el))return;typed.delete(el);
el.value='';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}))});
if(Date.now()>end)clearInterval(t)},200)})()`;
