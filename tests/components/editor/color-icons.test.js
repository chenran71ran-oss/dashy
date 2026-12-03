import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { shallowMount } from '@vue/test-utils';
import IconPicker from '@/components/InteractiveEditor/IconPicker.vue';
import { builtinIcons, builtinIconPath, iconCategories } from '@/utils/BuiltinIcons';

vi.mock('@/components/LinkItems/ItemIcon.vue', () => ({ default: { name: 'Icon', props: ['icon'], template: '<span />' } }));

describe('bundled OpenMoji icon catalog', () => {
  it('provides one consistent set of square, safe SVG assets with valid categories and unique saved identifiers', () => {
    const categories = new Set(iconCategories.map(category => category.id));
    expect(builtinIcons.length).toBeGreaterThan(150);
    expect(builtinIcons.every(entry => entry.pack === 'OpenMoji')).toBe(true);
    expect(new Set(builtinIcons.map(entry => entry.value)).size).toBe(builtinIcons.length);
    expect(builtinIcons.filter(entry => entry.common)).toHaveLength(24);
    for (const entry of builtinIcons) {
      expect(categories.has(entry.category)).toBe(true);
      expect(builtinIconPath(entry.value)).toBe(entry.src);
      expect(builtinIconPath(entry.emoji)).toBe(entry.src);
      const svg = readFileSync(resolve(process.cwd(), `public${entry.src}`), 'utf8');
      // Re-framed to a square box so every icon fills the same share of its tile
      const [, , width, height] = svg.match(/<svg\b[^>]*viewBox="([^"]+)"/)[1].split(' ').map(Number);
      expect(width).toBe(height);
      expect(svg).not.toMatch(/<(script|foreignObject)\b|(?:href|src)\s*=\s*["']/i);
    }
  });

  it('keeps the category list short', () => {
    expect(iconCategories.map(category => category.label)).toEqual(['常用', '全部', '服务器与网络', '开发与工具', '影音娱乐', '学习办公', '生活', '品牌']);
  });

  it('opens on the common icons, searches every category by Chinese or English, and emits the saved icon', async () => {
    const wrapper = shallowMount(IconPicker, { props: { modelValue: '' } });
    expect(wrapper.vm.builtinIcons).toHaveLength(0); // The catalog is not loaded until the library opens
    await wrapper.vm.toggle();
    expect(wrapper.vm.activeCategory).toBe('common');
    expect(wrapper.vm.matches).toHaveLength(24);
    await wrapper.setData({ activeCategory: 'brand' });
    expect(wrapper.vm.matches.every(entry => entry.value.startsWith('portal-'))).toBe(true);
    await wrapper.setData({ query: '数据库' });
    expect(wrapper.vm.matches.some(entry => entry.value === 'openmoji-card-file-box')).toBe(true);
    await wrapper.setData({ query: 'database', activeCategory: 'life' });
    expect(wrapper.vm.matches.some(entry => entry.value === 'openmoji-card-file-box')).toBe(true);
    await wrapper.setData({ query: '工具', activeCategory: 'common' });
    const tools = wrapper.get('button[aria-label="工具 / hammer and wrench"]');
    expect(tools.text()).toBe('工具');
    await tools.trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([['openmoji-hammer-and-wrench']]);
    expect(wrapper.vm.open).toBe(false);
    wrapper.unmount();
  });
});

describe('icons saved before the OpenMoji set', () => {
  it('maps retired pack values with a counterpart, and leaves the rest to the automatic icon', () => {
    expect(builtinIconPath('lucide-link')).toBe('/portal-icons/openmoji/link.svg');
    expect(builtinIconPath('lucide-monitor')).toBe('/portal-icons/openmoji/desktop-computer.svg');
    expect(builtinIconPath('fluent-rocket')).toBe('/portal-icons/openmoji/rocket.svg');
    expect(builtinIconPath('flat-color-graduation-cap')).toBe('/portal-icons/openmoji/graduation-cap.svg');
    expect(builtinIconPath('flat-color-database')).toBe('/portal-icons/openmoji/card-file-box.svg');
    expect(builtinIconPath('lucide-zodiac-leo')).toBe('');
  });

  it('draws emoji typed directly with the same artwork, so they match on every device', () => {
    expect(builtinIconPath('🛠️')).toBe('/portal-icons/openmoji/hammer-and-wrench.svg');
    expect(builtinIconPath('🛠')).toBe('/portal-icons/openmoji/hammer-and-wrench.svg');
    expect(builtinIconPath('📚')).toBe('/portal-icons/openmoji/books.svg');
    expect(builtinIconPath('🦀')).toBe('');
  });
});
