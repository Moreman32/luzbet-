import { h } from '../ui.js?v=2.8.1';
export function mount(root) {
  root.append(h('section', { class: 'container card stack' }, h('div', { class: 'eyebrow' }, 'Служебное помещение'),
    h('h1', {}, 'Кабинет ведущего'), h('p', {}, 'Вы не ведущий.'), h('p', { class: 'muted' }, 'Посторонним вход воспрещён. Посещение внесено в журнал.'),
    h('a', { class: 'btn', href: '#/lobby' }, 'Вернуться в приёмную')));
}
