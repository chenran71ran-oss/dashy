<template>
  <div v-if="effectiveIcon" :class="[`item-icon wrapper-${size}`, {'brand-icon': isBrand}]">
    <!-- Single-colour marks follow the theme text colour; optional brand layer underneath -->
    <span v-if="isGlyph" class="glyph-stack" :style="glyphUnder ? {backgroundImage: `url(${glyphUnder})`} : undefined" aria-hidden="true">
      <span :class="`glyph-icon ${size}`" :style="{maskImage: `url(${resolvedIcon})`, WebkitMaskImage: `url(${resolvedIcon})`}"></span>
    </span>
    <!-- Font-Awesome Icon -->
    <i v-else-if="iconType === 'font-awesome'" :class="`${effectiveIcon} ${size}`" ></i>
    <!-- Emoji Icon -->
    <i v-else-if="iconType === 'emoji' && !broken" :class="`emoji-icon ${size}`" >{{getEmoji(iconPath)}}</i>
    <!-- Material Design Icon -->
    <span v-else-if="iconType === 'mdi'" :class=" `mdi ${icon} ${size}`"></span>
    <!-- Simple-Icons (siPath resolved async after lazy-load) -->
    <svg v-else-if="iconType === 'si' && !broken" :class="`simple-icons ${size}`"
      role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path v-if="siPath" :d="siPath" />
    </svg>
    <!-- Standard image asset icon -->
    <!-- Dark single-colour website logo, background removed: follows the theme text colour -->
    <span v-else-if="iconPath && !broken && transparent?.mono" class="glyph-stack" aria-hidden="true">
      <span :class="`glyph-icon ${size}`" :style="{maskImage: `url(${transparent.src})`, WebkitMaskImage: `url(${transparent.src})`}"></span>
    </span>
    <img v-else-if="iconPath && !broken" :crossorigin="imageCrossOrigin" :src="transparent?.src || imageSource" :alt="title ? `${title} 图标` : ''" @error="onImageError" loading="eager" decoding="async" referrerpolicy="no-referrer"
      :class="['tile-icon', size, { broken, 'awaiting-transparency': transparent === undefined && !showOriginal }]"
    />
    <!-- Icon could not load: a glyph for the kind of site, else the first letter -->
    <span v-if="(broken || iconType === 'none') && standIn" class="glyph-stack stand-in" aria-hidden="true">
      <span :class="`glyph-icon ${size}`" :style="{maskImage: `url(${standIn})`, WebkitMaskImage: `url(${standIn})`}"></span>
    </span>
    <span v-else-if="broken || iconType === 'none'" class="icon-monogram" aria-hidden="true">{{ monogram }}</span>
  </div>
</template>

<script>
import { reactive } from 'vue';
import { matchPortalIcon, portalIconPath, portalIconStyle, websiteFavicon, websiteIcon } from '@/utils/PortalIcons';
import { builtinIconPath, isRetiredBuiltinIcon } from '@/utils/BuiltinIconPaths';
import { discoverSiteIcon, cachedSiteIcon } from '@/utils/SiteIcons';
import { iconCrossOrigin, iconImageSource } from '@/utils/IconImagePolicy';
import { canMakeTransparent, makeTransparent, transparentIcon } from '@/utils/IconTransparency';
import { standInIcon } from '@/utils/StandInIcons';
import ErrorHandler from '@/utils/logging/ErrorHandler';
import EmojiUnicodeRegex from '@/utils/EmojiUnicodeRegex';
import { asciiHash } from '@/utils/MiscHelpers';
import { faviconApi as defaultFaviconApi, faviconApiEndpoints, iconCdns } from '@/utils/config/defaults';

// The shortcode table (:rocket:) is only needed by cards that use one; shared once loaded
const emojiTable = reactive({ lookup: null, loading: null });
const loadEmojiTable = () => {
  emojiTable.loading ||= import('@/utils/emojis.json').then((mod) => { emojiTable.lookup = mod.default; }).catch(() => { emojiTable.loading = null; });
};

// simple-icons is heavy. So lazy load and then share across instances
let simpleIconsPromise = null;
const loadSimpleIcons = () => {
  if (!simpleIconsPromise) {
    simpleIconsPromise = import('simple-icons').catch((err) => {
      simpleIconsPromise = null;
      throw err;
    });
  }
  return simpleIconsPromise;
};

export default {
  name: 'Icon',
  props: {
    icon: { type: String, default: '' }, // Path to icon asset
    title: { type: String, default: '' },
    url: { type: String, default: '' }, // Used for fetching the favicon
    size: { type: String, default: '' }, // Either small, medium or large
  },
  computed: {
    /* Get appConfig from store */
    appConfig() {
      return this.$store.getters.appConfig;
    },
    effectiveIcon() {
      // An icon from a retired built-in pack with no OpenMoji counterpart: use the site's own icon.
      const icon = isRetiredBuiltinIcon(this.icon) ? (this.url ? 'auto' : '') : this.icon;
      return this.url ? websiteIcon({ icon, url: this.url, title: this.title }) : icon;
    },
    resolvedIcon() {
      if (this.effectiveIcon === 'auto') return matchPortalIcon(this.url, this.title)?.src || this.discoveredIcon || cachedSiteIcon(this.url,{page:true}) || websiteFavicon(this.url);
      return builtinIconPath(this.effectiveIcon) || portalIconPath(this.effectiveIcon) || this.effectiveIcon;
    },
    // UI glyphs and single-colour brand marks follow the theme text colour; colour artwork keeps its colours.
    isGlyph() { return this.resolvedIcon.startsWith('/portal-icons/lucide/') || portalIconStyle(this.resolvedIcon).mono; },
    glyphUnder() { return portalIconStyle(this.resolvedIcon).under; },
    isBrand() { return this.resolvedIcon.startsWith('/portal-icons/') || this.resolvedIcon === matchPortalIcon(this.url, this.title)?.src; },
    monogram() {
      const label = this.title || this.getHostName(this.url).replace(/^www\./, '') || '?';
      return Array.from(label)[0].toUpperCase();
    },
    /* Determines the type of icon */
    iconType() {
      return this.determineImageType(this.resolvedIcon);
    },
    /* Gets the icon path, dependent on icon type */
    iconPath() {
      if (this.broken) return undefined;
      if (this.attemptedFallback) return this.getFallbackIcon();
      if (this.triedSiteFavicon) return websiteFavicon(this.url);
      return this.getIconPath(this.resolvedIcon, this.url);
    },
    /* Through the icon proxy, a saved custom image that fails is retried as the site's root favicon */
    siteFaviconRetry() {
      const favicon = websiteFavicon(this.url);
      return !!(window.__KH_CLOUD_AUTH && favicon.startsWith('https://') && /^https:\/\//i.test(this.resolvedIcon) && favicon !== this.resolvedIcon);
    },
    standIn() { return standInIcon(this.title, this.url); },
    imageSource() { return iconImageSource(this.iconPath, { fallback: this.attemptedFallback }); },
    // Discovery depends only on these inputs; renaming a manual icon's title must not refetch.
    discoveryTarget() {
      if (this.effectiveIcon !== 'auto' || !this.url || matchPortalIcon(this.url, this.title)) return '';
      return this.url;
    },
    imageCrossOrigin() { return iconCrossOrigin(this.imageSource); },
  },
  data() {
    return {
      broken: false, // If true, was unable to resolve icon
      triedSiteFavicon: false, // Proxy retry with the site's /favicon.ico
      attemptedFallback: false,
      siPath: '', // Resolved SVG path for simple-icons (set async)
      discoveredIcon: '',
      iconRequest: 0,
      discoveryTimer: null,
      transparent: null, // undefined while a light background is being removed
      showOriginal: false,
      transparentTimer: null,
    };
  },
  watch: {
    resolvedIcon: { immediate: true, handler: 'resolveSimpleIcon' },
    imageSource: {
      immediate: true,
      handler(source) {
        clearTimeout(this.transparentTimer);
        this.showOriginal = false;
        const known = transparentIcon(source);
        if (known !== undefined || !canMakeTransparent(source)) { this.transparent = known ?? null; return; }
        // Briefly hold the original so a white square does not flash before its transparent version.
        this.transparent = undefined;
        this.transparentTimer = setTimeout(() => { this.showOriginal = true; }, 350);
        makeTransparent(source).then((result) => {
          if (this.imageSource !== source) return;
          clearTimeout(this.transparentTimer);
          this.transparent = result;
        });
      },
    },
    discoveryTarget: {
      immediate: true,
      handler(target, previous) {
        clearTimeout(this.discoveryTimer);
        const request = ++this.iconRequest;
        this.discoveredIcon = '';
        if (!target) return;
        // First render reads at once; edits wait until typing pauses, so partial
        // addresses in the editor do not each start a slow server-side page read.
        if (previous === undefined) this.discoverAutoIcon(request, target);
        else this.discoveryTimer = setTimeout(() => this.discoverAutoIcon(request, target), 450);
      },
    },
  },
  beforeUnmount() {
    this.iconRequest += 1; clearTimeout(this.discoveryTimer); this.discoveryTimer = null;
    clearTimeout(this.transparentTimer); this.transparentTimer = null;
  },
  methods: {
    async discoverAutoIcon(request, target) {
      let host;
      try { host = new URL(target).hostname; } catch { return; }
      if (!host.includes('.')) return;
      const result = await discoverSiteIcon(target, { page: true });
      if (request === this.iconRequest) this.discoveredIcon = result.icon;
    },
    /* Determine icon type, e.g. local or remote asset, SVG, favicon, font-awesome, etc */
    determineImageType(img) {
      let imgType;
      if (!img) imgType = 'none';
      else if (this.isUrl(img)) imgType = 'url';
      else if (this.isImage(img)) imgType = 'img';
      else if (img.includes('fa-')) imgType = 'font-awesome';
      else if (img.includes('mdi-')) imgType = 'mdi';
      else if (img.includes('si-')) imgType = 'si';
      else if (img.includes('hl-')) imgType = 'home-lab-icons';
      else if (img.includes('sh-')) imgType = 'selfhst-icons';
      else if (img.includes('favicon-')) imgType = 'custom-favicon';
      else if (img === 'favicon') imgType = 'favicon';
      else if (img === 'generative') imgType = 'generative';
      else if (this.isEmoji(img).isEmoji) imgType = 'emoji';
      else imgType = 'none';
      return imgType;
    },
    /* Return the path to icon asset, depending on icon type */
    getIconPath(img, url) {
      switch (this.determineImageType(img)) {
        case 'url': return img;
        case 'img': return this.getLocalImagePath(img);
        case 'favicon': return this.getFavicon(url);
        case 'custom-favicon': return this.getCustomFavicon(url, img);
        case 'generative': return this.getGenerativeIcon(url);
        case 'mdi': return img; // Material design icons
        // case 'simple-icons': return this.getSimpleIcon(img);
        case 'home-lab-icons': return this.getHomeLabIcon(img);
        case 'selfhst-icons': return this.getSelfhstIcon(img); // selfh.st/icons
        case 'svg': return img; // Local SVG icon
        case 'emoji': return img; // Emoji/ unicode
        default: return '';
      }
    },
    /* Check if a string is in a URL format. Used to identify tile icon source */
    isUrl(str) {
      const pattern = new RegExp(/(http|https):\/\/(\w+:{0,1}\w*)?(\S+)(:[0-9]+)?(\/|\/([\w#!:.?+=&%!\-/]))?/);
      return pattern.test(str);
    },
    /* Returns true if the input is a path to an image file */
    isImage(img) {
      const fileExtRegex = /(?:\.([^.]+))?$/;
      const validImgExtensions = ['svg', 'png', 'jpg'];
      const splitPath = fileExtRegex.exec(img);
      if (splitPath.length >= 1) return validImgExtensions.includes(splitPath[1]);
      return false;
    },
    /* Determines if a given string is an emoji, and if so what type it is */
    isEmoji(img) {
      if (EmojiUnicodeRegex.test(img) && img.match(/./gu).length) { // Is a unicode emoji
        return { isEmoji: true, emojiType: 'glyph' };
      } else if (new RegExp(/^:.*:$/).test(img)) { // Is a shortcode emoji
        return { isEmoji: true, emojiType: 'shortcode' };
      } else if (img.substring(0, 2) === 'U+' && img.length === 7) {
        return { isEmoji: true, emojiType: 'unicode' };
      }
      return { isEmoji: false, emojiType: '' };
    },
    /* Returns the corresponding emoji for a shortcode, or shows error if not found */
    getShortCodeEmoji(emojiCode) {
      if (!emojiTable.lookup) { loadEmojiTable(); return null; } // Re-renders when the table arrives
      if (emojiTable.lookup[emojiCode]) {
        return emojiTable.lookup[emojiCode];
      } else {
        // this.imageNotFound(`No emoji found with name '${emojiCode}'`);
        return null;
      }
    },
    /* Formats and gets emoji from either unicode, shortcode or glyph */
    getEmoji(emojiCode) {
      const { emojiType } = this.isEmoji(emojiCode);
      if (emojiType === 'shortcode') { // Short code emoji
        return this.getShortCodeEmoji(emojiCode);
      } else if (emojiType === 'unicode') { // Unicode emoji
        return String.fromCodePoint(parseInt(emojiCode.substr(2), 16));
      } else if (emojiType === 'glyph') { // Emoji is a glyph
        return emojiCode;
      }
      this.imageNotFound(`Unrecognized emoji: '${emojiCode}'`);
      return null;
    },
    /* Get favicon URL, for items which use the favicon as their icon */
    getFavicon(fullUrl, specificApi) {
      const fullUrlTrue = fullUrl || '';
      const faviconApi = specificApi || this.appConfig.faviconApi || defaultFaviconApi;
      if (this.shouldUseDefaultFavicon(fullUrlTrue) || faviconApi === 'local') { // Check if we should use local icon
        const urlParts = fullUrlTrue.split('/');
        if (urlParts.length >= 2) return `${urlParts[0]}/${urlParts[1]}/${urlParts[2]}/${iconCdns.faviconName}`;
      } else if (fullUrlTrue.includes('http')) { // Service is running publicly
        const host = this.getHostName(fullUrlTrue);
        const endpoint = faviconApiEndpoints[faviconApi];
        return endpoint.replace('$URL', host);
      }
      return '';
    },
    /* Get the URL for a favicon, but using the non-default favicon API */
    getCustomFavicon(fullUrl, faviconIdentifier) {
      let errorMsg;
      const faviconApi = faviconIdentifier.split('favicon-')[1];
      if (!faviconApi) {
        errorMsg = 'Favicon API not specified';
      } else if (!Object.keys(faviconApiEndpoints).includes(faviconApi) && faviconApi !== 'local') {
        errorMsg = `The specified favicon API, '${faviconApi}' cannot be found.`;
      } else {
        return this.getFavicon(fullUrl, faviconApi);
      }
      // Error encountered, favicon service not found
      this.imageNotFound(errorMsg);
      return undefined;
    },
    /* If using favicon for icon, and if service is running locally (determined by local IP) */
    /* or if user prefers local favicon, then return true */
    shouldUseDefaultFavicon(fullUrl) {
      const isLocalIP = /(127\.)|(192\.168\.)|(10\.)|(172\.1[6-9]\.)|(172\.2[0-9]\.)|(172\.3[0-1]\.)|(::1$)|([fF][cCdD])|(localhost)/;
      return (isLocalIP.test(fullUrl) || this.appConfig.faviconApi === 'local');
    },
    /* Fetches the path of local images, from Docker container */
    getLocalImagePath(img) {
      return img.startsWith('/') ? img : `/${iconCdns.localPath}/${img}`;
    },
    /* Formats the URL for fetching the generative icons */
    getGenerativeIcon(url, cdn) {
      const host = encodeURI(url) || Math.random().toString();
      return (cdn || iconCdns.generative).replace('{icon}', asciiHash(host));
    },
    /* Loads SVG path for simple-icons ID. Only loads SI module on first use */
    async resolveSimpleIcon() {
      const requestedIcon = this.resolvedIcon;
      this.broken = false;
      this.triedSiteFavicon = false;
      this.attemptedFallback = false;
      this.siPath = '';
      if (this.iconType !== 'si' || !this.icon) {
        this.siPath = '';
        return;
      }
      let mod;
      try {
        mod = await loadSimpleIcons();
      } catch {
        this.imageNotFound('Failed to load simple-icons module');
        return;
      }
      if (this.resolvedIcon !== requestedIcon) return;
      const imageName = this.resolvedIcon.slice(3).toLowerCase();
      const icon = Object.values(mod).find((entry) => entry?.slug === imageName);
      if (!icon) {
        this.imageNotFound(`No icon was found for '${imageName}' in Simple Icons`);
        this.siPath = '';
        return;
      }
      this.siPath = icon.path;
    },
    getSelfhstIcon(img, cdn) {
      const imageName = img.slice(3).toLocaleLowerCase();
      return (cdn || iconCdns.sh).replace('{icon}', imageName);
    },
    /* Gets home-lab icon from GitHub */
    getHomeLabIcon(img, cdn) {
      const imageName = img.replace('hl-', '').toLocaleLowerCase();
      return (cdn || iconCdns.homeLabIcons).replace('{icon}', imageName);
    },
    /* For a given URL, return the hostname only. Used for favicon and generative icons */
    getHostName(url) {
      if (!url) return '';
      try {
        return new URL(url).hostname;
      } catch {
        ErrorHandler('Unable to format URL');
        return url;
      }
    },
    /* Called when the path to the image cannot be resolved */
    imageNotFound(errorMsg) {
      let outputMessage;
      if (errorMsg && typeof errorMsg === 'string') {
        outputMessage = errorMsg;
      } else if (!this.icon) {
        outputMessage = 'Icon not specified';
      } else {
        outputMessage = `The path to '${this.icon}' could not be resolved`;
      }
      ErrorHandler(outputMessage);
      this.broken = true;
    },
    /* On <img> error: try fallback once; if none available or already tried, mark broken */
    onImageError() {
      if (!this.attemptedFallback && !this.triedSiteFavicon && this.siteFaviconRetry) {
        this.triedSiteFavicon = true;
        return;
      }
      if (this.attemptedFallback || this.getFallbackIcon() === undefined) {
        this.broken = true;
        return;
      }
      this.attemptedFallback = true;
    },
    /* Returns fallback URL for icon types that have one, else undefined */
    getFallbackIcon() {
      const iconType = this.iconType || '';
      if (this.isBrand && this.resolvedIcon.startsWith('/portal-icons/')) return websiteFavicon(this.url) || undefined;
      // A site may refuse server-side favicon requests. Prefer its bundled brand;
      // Other custom images get one anonymous/CORS-only browser retry. Protected
      // images must fail quietly rather than invoke a browser password dialog.
      if (window.__KH_CLOUD_AUTH && /^https:\/\//i.test(this.resolvedIcon)) return matchPortalIcon(this.url, this.title)?.src || this.resolvedIcon;
      if (this.icon === 'auto' && this.discoveredIcon && this.discoveredIcon !== websiteFavicon(this.url)) return websiteFavicon(this.url) || undefined;
      if (iconType.includes('favicon')) return this.getFavicon(this.url, 'local');
      if (iconType === 'generative') return this.getGenerativeIcon(this.url, iconCdns.generativeFallback);
      if (iconType === 'home-lab-icons') return this.getHomeLabIcon(this.icon, iconCdns.homeLabIconsFallback);
      return undefined;
    },
  },
};
</script>

<style lang="scss">

/* Icon wraper */
.item-icon {
  border-radius: var(--curve-factor);
  &.wrapper-medium {
    min-height: 2.5rem;
  }
  &.wrapper-large {
    min-width: 3.5rem;
    text-align: center;
  }
}

  /* Default Image Icon */
  .tile-icon {
      min-width: 1rem;
      max-width: 2rem;
      min-height: 1rem;
      max-height: 2rem;
      object-fit: cover;
      filter: var(--item-icon-transform);
      border-radius: var(--curve-factor);
      &.small {
        max-width: 1.5rem;
        max-height: 1.5rem;
      }
      &.large {
        max-width: 3rem;
        max-height: 3rem;
      }
      &.broken {
        display: none;
      }
  }
  /* Font-Awesome and Material Design Icons */
  i.fas, i.fab, i.far, i.fal, i.fad, span.mdi {
    font-size: 2rem;
    color: currentColor;
    margin: 1px 4px;
    &.small {
      font-size: 1.5rem;
    }
    &.large {
      font-size: 2.5rem;
    }
  }
  span.mdi {
    font-size: 2.5rem;
  }
  object.tile-icon {
    width: 55px;
    height: 55px;
    svg, svg g, svg g path {
      fill: currentColor;
    }
  }
  .item-icon .simple-icons {
    width: 2rem;
    height: 2rem;
    &.small { width: 1.5rem; height: 1.5rem; }
    &.large { width: 2.5rem; height: 2.5rem; }
  }

  .item-icon .simple-icons path {
    fill: currentColor;
  }
  /* Emoji Icons */
  i.emoji-icon {
    font-style: normal;
    font-size: 2rem;
    margin: 0;
    &.small {
      font-size: 1.5rem;
    }
    &.large {
      font-size: 2.5rem;
    }
  }
  /* Icon Not Found */
  .missing-image {
    width: 2rem;
    &.small {
      width: 1.5rem !important;
    }
    &.large {
      width: 2.5rem;
    }
    path {
      fill: currentColor;
    }
  }
</style>

<style scoped>
.icon-monogram { display: inline-grid; place-items: center; width: 2rem; height: 2rem; border-radius: 8px; background: var(--primary-transparent-60, #8882); font-family: sans-serif; font-weight: 700; line-height: 1; }
.brand-icon img.tile-icon { object-fit: contain; filter: none !important; padding: 0 !important; }
.tile-icon.awaiting-transparency { opacity: 0; }
.glyph-stack { display: inline-grid; place-items: center; background-size: contain; background-repeat: no-repeat; background-position: center; }
</style>
