import { shallowMount, flushPromises } from '@vue/test-utils';
import ItemIcon from '@/components/LinkItems/ItemIcon.vue';
import { builtinIcons } from '@/utils/BuiltinIcons';
import { builtinIconPath } from '@/utils/BuiltinIconPaths';
import { configChanged, primeRootConfig, takeRootConfig } from '@/utils/BootConfig';
import index from '@/utils/builtin-icon-index.json';

const mountIcon = icon => shallowMount(ItemIcon, { props: { icon, title: 'T' }, global: { mocks: { $store: { getters: { appConfig: {} } } } } });

it('the start-up icon index resolves every catalog icon to the same file, and nothing else', () => {
  expect(builtinIcons.length).toBeGreaterThan(150);
  for (const entry of builtinIcons) expect(builtinIconPath(entry.value)).toBe(entry.src);
  expect(index.openmoji.split('|')).toHaveLength(builtinIcons.length);
  for (const value of ['openmoji-not-an-icon', 'lucide-not-an-icon', 'flat-color-', 'fluent', '🦀', '', undefined, 'https://x.example/lucide-book.svg']) expect(builtinIconPath(value)).toBe('');
  // The index must stay a small fraction of the catalog it replaces at start-up
  expect(JSON.stringify(index).length).toBeLessThan(10000);
});

it('shortcode emoji appear once their table has loaded, glyph emoji immediately', async () => {
  const glyph = mountIcon('🦀');
  expect(glyph.find('.emoji-icon').text()).toBe('🦀');
  const shortcode = mountIcon(':crab:');
  await flushPromises(); await new Promise(resolve => setTimeout(resolve, 50)); await flushPromises();
  expect(shortcode.find('.emoji-icon').text()).toBe('🦀');
  glyph.unmount(); shortcode.unmount();
});

it('emoji in the bundled set use its artwork; retired pack icons without one fall back to the site icon', () => {
  const bundled = mountIcon('🚀');
  expect(bundled.find('img').attributes('src')).toBe('/portal-icons/openmoji/rocket.svg');
  const retired = shallowMount(ItemIcon, { props: { icon: 'lucide-zodiac-leo', title: 'T', url: 'https://example.com/' }, global: { mocks: { $store: { getters: { appConfig: {} } } } } });
  expect(retired.vm.effectiveIcon).toBe('auto');
  bundled.unmount(); retired.unmount();
});

it('the primed root configuration is handed over once, and unchanged polls are ignored', async () => {
  expect(takeRootConfig()).toBe(null);
  primeRootConfig(Promise.resolve({ sections: [] }));
  expect(await takeRootConfig()).toEqual({ sections: [] });
  expect(takeRootConfig()).toBe(null);
  expect(configChanged('{"config":{"a":1}}')).toBe(true);
  expect(configChanged('{"config":{"a":1}}')).toBe(false);
  expect(configChanged('{"config":{"a":2}}')).toBe(true);
});
