// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';

import UiPicker from '../../src/components/ui/UiPicker.vue';

const options = ['Audit', 'Baking', 'Care', 'Design', 'Energy', 'Food', 'Games', 'Health', 'Internal audit', 'Law', 'Music', 'Nursing', 'Optics'].map((value) => ({ value, hint: value === 'Law' ? 'Legal' : '' }));
function setup(modelValue: string | string[]) {
  const view = mount(UiPicker, {
    attachTo: document.body,
    props: { modelValue, options, label: 'Tracks', 'onUpdate:modelValue': (value: string | string[]) => view.setProps({ modelValue: value }) },
  });
  const names = () => view.findAll('[role=option]').map((el) => el.get('.text').element.firstChild!.textContent);
  return { view, names };
}

it('searches names and hints, and ticks every match at once', async () => {
  const { view, names } = setup(['Food']);
  await view.get('button').trigger('click');
  expect(names()[0]).toBe('Food');
  await view.get('input').setValue('legal');
  expect(names()).toEqual(['Law']);
  await view.get('input').setValue('audit');
  expect(names()).toEqual(['Audit', 'Internal audit']);
  await view.findAll('.summary button')[0].trigger('click');
  expect(view.props('modelValue')).toEqual(['Food', 'Audit', 'Internal audit']);
  await view.findAll('.summary button')[0].trigger('click');
  expect(view.props('modelValue')).toEqual([]);
  view.unmount();
});

it('works from the keyboard and returns focus on Escape or a single choice', async () => {
  const { view } = setup('Audit');
  const trigger = view.get('button');
  await trigger.trigger('keydown', { key: 'ArrowDown' });
  await view.get('input').trigger('keydown', { key: 'ArrowDown' });
  await view.get('input').trigger('keydown', { key: 'Enter' });
  expect(view.props('modelValue')).toBe('Baking');
  expect(view.find('[role=listbox]').exists()).toBe(false);
  expect(document.activeElement).toBe(trigger.element);
  await trigger.trigger('click');
  await view.get('input').trigger('keydown', { key: 'Escape' });
  expect(view.find('[role=listbox]').exists()).toBe(false);
  expect(document.activeElement).toBe(trigger.element);
  view.unmount();
});
