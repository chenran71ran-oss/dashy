<template>
  <div class="icon-picker">
    <label class="icon-input-label">{{ label }}</label>
    <div class="icon-input-row">
      <Icon :icon="modelValue || '🔗'" :url="url" :title="siteTitle" size="small" class="icon-preview" />
      <input :aria-label="label" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" placeholder="选择图标，或粘贴图片网址" />
      <button type="button" @click="toggle" :aria-expanded="open">{{ open ? '收起' : '选择图标' }}</button>
    </div>
    <div v-if="allowAuto" class="auto-tools">
      <p class="picker-hint">{{ usesAutomaticIcon ? '自动：品牌图库 → 当前页面声明图标与应用清单 → favicon。首字仅为加载失败占位。' : '当前为手动图标，预览与主页、工作台一致。' }}</p>
      <button type="button" class="auto-button" @click="choose('auto')">自动匹配图标</button>
      <button type="button" class="auto-button read-site-icon" aria-label="读取网站图标" @click="readWebsiteIcon" :disabled="fetching || !url">{{ fetching ? '正在读取…' : '↻ 读取当前网站图标' }}</button>
      <p v-if="discoveryNote" class="picker-hint" role="status" :data-icon-reason="discoveryReason">{{ discoveryNote }}</p>
    </div>
    <div v-if="open" class="icon-library">
      <input v-model="query" aria-label="搜索图标" placeholder="搜索名称，如 服务器、音乐、GitHub、cloud" />
      <nav class="icon-categories" aria-label="图标分类"><button v-for="category in categories" :key="category.id" type="button" :aria-pressed="category.id === activeCategory" @click="activeCategory = category.id">{{ category.label }}</button></nav>
      <p class="picker-hint">{{ matches.length }} 个图标 · 统一的彩色 OpenMoji 风格，可搜索中文或英文；搜索品牌名时还会列出更多品牌标志。</p>
      <div class="icon-grid">
        <button v-for="entry in matches.slice(0, visibleCount)" :key="entry.value" type="button" @click="choose(entry.value)" :title="entry.title" :aria-label="entry.title">
          <Icon v-if="entry.src" :icon="entry.value" size="small" />
          <svg v-else-if="entry.path" viewBox="0 0 24 24" aria-hidden="true"><path :d="entry.path" :fill="entry.hex ? '#' + entry.hex : 'currentColor'" /></svg>
          <span class="icon-name">{{ entry.label || entry.title }}</span>
        </button>
      </div>
      <p v-if="loading" role="status">正在加载图标库…</p>
      <p v-else-if="!matches.length">没有匹配结果，可直接填写 emoji 或图片网址。</p>
      <button v-if="matches.length > visibleCount" type="button" class="load-more-icons" @click="visibleCount += 48">加载更多（已显示 {{ visibleCount }} / {{ matches.length }}）</button>
      <p v-if="loadError">图标库暂时无法加载，仍可使用常用图标。</p>
    </div>
  </div>
</template>
<script>
import { portalIcons, websiteIcon } from '@/utils/PortalIcons';
// The searchable catalog is large; it is fetched when the library is first opened.
let catalog;
const loadCatalog = () => (catalog ||= import('@/utils/BuiltinIcons').catch((error) => { catalog = null; throw error; }));
import { discoverSiteIcon, verifySiteIcon } from '@/utils/SiteIcons';
import Icon from '@/components/LinkItems/ItemIcon.vue';
// Brand logos beyond the bundled catalog (simple-icons) are only offered for a search.
// Built once and frozen: thousands of entries shared by every picker, never made reactive.
let library;
const loadLibrary = () => (library ||= import('simple-icons').then(icons => Object.freeze(Object.values(icons).filter(e => e && e.slug && e.path).map(e => Object.freeze({ slug: e.slug, title: e.title, path: e.path, hex: e.hex, value: 'si-' + e.slug, category: 'brand', tags: '品牌' })))).catch((error) => { library = null; throw error; }));
export default {
  components: { Icon }, props: { modelValue: { type: String, default: '' }, label: { type: String, default: '图标' }, url: { type: String, default: '' }, siteTitle: { type: String, default: '' }, allowAuto: Boolean }, emits: ['update:modelValue'],
  data: () => ({ open: false, query: '', activeCategory: 'common', categories: [], builtinIcons: [], visibleCount: 48, entries: [], loading: false, loadError: false, fetching: false, discoveryNote: '', discoveryReason: '', discoveryRequest: 0 }),
  watch: { url() { this.discoveryRequest += 1; this.fetching=false; this.discoveryNote=''; }, query(value) { this.visibleCount = 48; if (value.trim()) this.loadBrandLibrary(); }, activeCategory() { this.visibleCount = 48; } },
  beforeUnmount() { this.discoveryRequest += 1; },
  computed: {
    usesAutomaticIcon() { const resolved = websiteIcon({ icon: this.modelValue, url: this.url, title: this.siteTitle }); return this.modelValue === 'auto' || resolved !== this.modelValue; },
    catalog() {
      const icons = this.builtinIcons.map(e => ({ ...e, label: e.title.split(' / ')[0] }));
      const brands = portalIcons.map(e => ({ ...e, value: 'portal-' + e.id, slug: e.id, category: 'brand', tags: '品牌 ' + (e.aliases || []).join(' ') }));
      return [...icons, ...brands];
    },
    matches() {
      const q = this.query.trim().toLowerCase().replace(/^si-/, '');
      const covered = new Set([...portalIcons.map(e => e.id), 'googlegemini']);
      const all = q ? [...this.catalog, ...this.entries.filter(e => !covered.has(e.slug))] : this.catalog;
      const seen = new Set();
      const filtered = all.filter(e => {
        // A search looks across every category; browsing shows one category at a time.
        const matchesCategory = q || this.activeCategory === 'all' || (this.activeCategory === 'common' ? e.common : e.category === this.activeCategory);
        const matches = matchesCategory && (!q || (e.title + ' ' + (e.slug || '') + ' ' + (e.tags || '')).toLowerCase().includes(q));
        if (!matches || seen.has(e.value)) return false;
        seen.add(e.value);
        return true;
      });
      if (!q) return filtered;
      const relevance = e => e.title.toLowerCase() === q || e.slug === q ? 3 : `${e.title} ${e.slug || ''}`.toLowerCase().includes(q) ? 2 : 1;
      return filtered.sort((a, b) => relevance(b) - relevance(a));
    },
  },
  methods: {
    async readWebsiteIcon() {
      const request=++this.discoveryRequest; this.fetching=true;this.discoveryNote='';
      const result=await discoverSiteIcon(this.url,{force:true,page:true});
      if(request!==this.discoveryRequest)return;
      this.discoveryReason=result.reason||'';
      if(result.icon && result.verified && !(await verifySiteIcon(result.icon))) {
        if(request!==this.discoveryRequest)return;
        this.fetching=false;this.discoveryReason='image-load';
        this.discoveryNote='读取到图片地址，但浏览器无法显示，已保留原图标。请从图库选择或填写其他图片地址。';return;
      }
      if(request!==this.discoveryRequest)return;
      this.fetching=false;
      if(result.icon && result.verified){
        this.choose(result.icon);
        this.discoveryNote=result.source==='catalog'?'已读取核实的官方图标，可在左侧预览。':'已读取并验证网站图标，可在左侧预览。';
      }
      else {
        const problem=result.reason==='login-required'?'总站登录已过期，请重新登录后读取':result.reason==='dns'?'暂无法解析网站':result.reason==='timeout'?'读取网站超时':result.reason==='public-site-required'?'仅支持公开 HTTPS 网站':result.reason==='dynamic-metadata'?'页面可能动态加载图标，未能从公开元数据读取':result.reason==='http-403'?'网站拒绝服务器读取（HTTP 403）':result.reason?.startsWith('http-')?`网站返回 HTTP ${result.reason.slice(5)}，未能读取图标`:'未找到可用的网站图标';
        this.discoveryNote=`${problem}，已保留原图标。可从图库选择或填写图片地址。`;
      }
    },
    choose(value) { this.$emit('update:modelValue', value); this.open = false; },
    async toggle() {
      this.open = !this.open;
      if (!this.open || this.builtinIcons.length) return;
      this.loading = true;
      try { const { builtinIcons, iconCategories } = await loadCatalog(); this.builtinIcons = Object.freeze(builtinIcons); this.categories = iconCategories; }
      catch { this.loadError = true; }
      finally { this.loading = false; }
    },
    async loadBrandLibrary() {
      if (this.entries.length) return;
      try { this.entries = await loadLibrary(); } catch { /* Bundled icons remain available. */ }
    },
  },
};
</script>
<style scoped lang="scss">
.icon-picker { min-width: 0; width: 100%; }
.icon-input-label { display: block; margin-bottom: 0.4rem; }
.icon-input-row { display: flex; gap: 0.5rem; align-items: center; }
input { width: 100%; min-width: 0; box-sizing: border-box; padding: 0.65rem; color: var(--interactive-editor-color); background: var(--interactive-editor-background); border: 1px solid currentColor; border-radius: var(--curve-factor-small); font-size: 1rem; }
.icon-input-row input { flex: 1; }
.icon-preview { flex-shrink: 0; width: 2rem; }
button { padding: 0.5rem; min-height: 44px; color: var(--interactive-editor-color); background: var(--interactive-editor-background); border: 1px solid currentColor; border-radius: var(--curve-factor-small); cursor: pointer; white-space: normal; }
button:hover, button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.icon-library { margin-top: 0.6rem; padding: 0.7rem; border: 1px dashed currentColor; border-radius: var(--curve-factor); }
p { font-size: 0.75rem; opacity: 0.85; }
.icon-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(86px, 1fr)); gap: 0.45rem; }
.icon-grid button { display: flex; flex-direction: column; align-items: center; min-height: 64px; min-width: 0; gap: 0.3rem; }
.icon-name { font-size: 0.7rem; max-width: 100%; white-space: normal; overflow-wrap: anywhere; line-height: 1.4; }
.auto-button { padding: 0.25rem 0.4rem; font-size: 0.75rem; }
.auto-tools { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.auto-tools p { width: 100%; margin: 0.4rem 0; }
.read-site-icon { border-style: solid; font-weight: 600; }
.icon-categories { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.7rem 0; }
.icon-categories button { font-size: 0.75rem; }
.icon-categories button[aria-pressed='true'] { background: var(--interactive-editor-color); color: var(--interactive-editor-background); }
.load-more-icons { width: 100%; margin-top: 0.8rem; }
svg { width: 24px; height: 24px; }
</style>
