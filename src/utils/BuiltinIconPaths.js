// Resolves a built-in icon value to its bundled OpenMoji file. Accepts `openmoji-*` values,
// emoji typed directly (so they look the same on every device), and values saved from the
// retired Lucide / Fluent / Icons8 packs that have a close OpenMoji counterpart.
// Generated index only: the searchable catalog is loaded by the icon picker on demand.
import index from './builtin-icon-index.json';

const names = new Set(index.openmoji.split('|'));
const bare = value => value.replace(/️/g, '');
// Retired packs: value suffix → OpenMoji slug. Anything else falls back to the automatic icon.
const retired = {
  lucide: 'link globe:globe-with-meridians cloud monitor:desktop-computer server:desktop-computer book:closed-book book-open:open-book library:books music:musical-note film:clapper-board clapperboard:clapper-board tv:television gamepad-2:video-game camera image:framed-picture shield shield-check:shield lock:locked lock-keyhole:locked key key-round:key settings:gear wrench hammer code:laptop terminal:keyboard laptop database:card-file-box hard-drive:computer-disk folder:file-folder folder-open:open-file-folder file:page-facing-up file-text:page-facing-up mail:envelope calendar bell house shopping-cart shopping-bag:shopping-bags star heart:red-heart rocket bot:robot sparkles brain search:magnifying-glass-tilted-left activity:bar-chart gauge:stopwatch chart-column:bar-chart network:satellite-antenna wifi:antenna-bars newspaper graduation-cap landmark:classical-building messages-square:speech-balloon message-circle:speech-balloon users:busts-in-silhouette user:bust-in-silhouette credit-card map:world-map compass plane:airplane car:automobile coffee:hot-beverage headphones:headphone mic:microphone radio package box:package container:spouting-whale printer smartphone:mobile-phone keyboard puzzle:puzzle-piece bug flask-conical:test-tube lightbulb:light-bulb pencil palette:artist-palette trophy gift:wrapped-gift sun moon:crescent-moon cloud-sun:sun-behind-small-cloud thermometer flame:fire clock:alarm-clock alarm-clock timer:stopwatch briefcase building:office-building notebook notebook-pen:memo sticky-note:memo clipboard clipboard-list:clipboard list-todo:check-mark-button square-check:check-mark-button bookmark pin:pushpin paperclip trash:wastebasket wallet:money-bag banknote:money-bag scale:balance-scale plug:electric-plug battery satellite magnet siren:police-car-light triangle-alert:warning id-card:identification-card dice-5:game-die tent mountain:snow-capped-mountain tree-deciduous:deciduous-tree tree-pine:deciduous-tree flower:cherry-blossom sprout:seedling cat:cat-face dog:dog-face paw-print:paw-prints bike:bicycle train-front:train map-pin:round-pushpin pizza pill stethoscope dumbbell:flexed-biceps joystick guitar piano:musical-keyboard',
  'flat-color': 'home:house settings:gear services:gear database:card-file-box calendar planner:spiral-calendar music:musical-note camera compact-camera:camera gallery:framed-picture picture:framed-picture stack-of-photos:framed-picture document:page-facing-up file:page-facing-up folder:file-folder opened-folder:open-file-folder globe:globe-with-meridians link lock:locked unlock:locked key privacy:shield data-protection:shield safe:locked-with-key search:magnifying-glass-tilted-left library:books reading:books reading-ebook:open-book kindle:open-book news:newspaper idea:light-bulb clock:alarm-clock alarm-clock calculator:abacus command-line:keyboard display:desktop-computer multiple-devices:desktop-computer phone:telephone smartphone-tablet:mobile-phone iphone:mobile-phone phone-android:mobile-phone cell-phone:mobile-phone android-os:mobile-phone print:printer headset:headphone film:film-frames film-reel:film-frames clapperboard:clapper-board camcorder:movie-camera video-file:movie-camera speaker:speaker-high-volume bar-chart statistics:bar-chart combo-chart:bar-chart pie-chart:bar-chart line-chart:chart-increasing area-chart:chart-increasing sales-performance:chart-increasing todo-list:check-mark-button approval:check-mark-button ok:check-mark-button checkmark:check-mark-button comments:speech-balloon sms:speech-balloon collaboration:busts-in-silhouette conference-call:busts-in-silhouette businessman:bust-in-silhouette manager:bust-in-silhouette briefcase business:briefcase graduation-cap diploma-1:graduation-cap bookmark package shop:shopping-bags paid:credit-card donate:money-bag currency-exchange:coin electricity:electric-plug full-battery:battery charge-battery:battery wi-fi-logo:antenna-bars data-backup:floppy-disk filing-cabinet:file-cabinet engineering:hammer-and-wrench puzzle:puzzle-piece deployment:building-construction linux:penguin debian:penguin rating:star like:red-heart assistant:robot ruler:triangular-ruler inspection:magnifying-glass-tilted-right binoculars:magnifying-glass-tilted-right biotech:test-tube mind-map:brain organization:office-building department:office-building',
  // Fluent Emoji names are emoji names; those kept in the OpenMoji set resolve by name.
  fluent: '',
};
const legacy = Object.fromEntries(Object.entries(retired).map(([pack, list]) => [pack, Object.fromEntries(list.split(' ').filter(Boolean).map(pair => { const [from, to = from] = pair.split(':'); return [from, to]; }))]));

function slugFor(value) {
  if (typeof value !== 'string' || !value) return '';
  const emoji = index.emoji[bare(value)];
  if (emoji) return emoji;
  const [, pack, name] = value.match(/^(openmoji|lucide|fluent|flat-color)-(.+)$/) || [];
  if (pack === 'openmoji') return names.has(name) ? name : '';
  if (pack === 'fluent') return names.has(name) ? name : '';
  if (pack) return legacy[pack][name.replace(/_/g, '-')] || '';
  return '';
}
export function builtinIconPath(value) {
  const slug = slugFor(value);
  return slug ? `/portal-icons/openmoji/${slug}.svg` : '';
}
// A value saved from a retired pack with no counterpart; website cards use their automatic icon.
export function isRetiredBuiltinIcon(value) {
  return typeof value === 'string' && /^(lucide|fluent|flat-color)-./.test(value) && !builtinIconPath(value);
}
