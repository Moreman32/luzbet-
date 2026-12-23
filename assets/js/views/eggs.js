import { northPlans } from "../north-secrets.js";
import { isNightCase } from "../night-shift.js";
import { clues, decoder } from "../studio-secrets.js";
import { avatarWithFrame, nameplate } from "../cosmetics.js?v=2.9.1";
// Страница «Пасхалки»: все секреты конторы с подсказками, премиями и статусом находок.
// Подсказка видна сразу; прямой рецепт — по кнопке «Сильная подсказка», чтобы искать было интересно.
import { rpc } from "../api.js?v=2.9.1";
import { h, fmt } from "../ui.js?v=2.9.1";
import { requestEggMotion, submitTvCode } from "../eggs.js?v=2.9.1";

const HINTS = {
  drop: ["Самый страшный сон DBA. Наберите его в любом текстовом поле сайта — сохранять не нужно.",
    "Откройте «Профиль» и в поле имени напечатайте: DROP TABLE users. Имя не сохраняйте — пасхалка сработает при вводе."],
  select: ["Касса — не база данных. Но что, если задать ей вопрос на её родном языке?",
    "В любом текстовом поле (например, имя в «Профиле») напечатайте: SELECT * FROM wallets."],
  logo: ["Логотип в шапке очень не любит, когда в него настойчиво стучат.",
    "Кликните по логотипу «ЛУЗБЕТ» в левом верхнем углу 7 раз подряд, быстро — без пауз больше двух секунд."],
  complaint: ["В конторе есть отдел, куда все ходят ругаться. Дверь в него спрятана за логотипом.",
    "После 7 быстрых кликов по логотипу откроется форма жалобы. Выберите тему и нажмите «Подать жалобу»."],
  not_found: ["Некоторые разделы отсутствуют даже в бухгалтерском реестре.", "Откройте любой несуществующий адрес после #/ и нажмите на букву индекса в плане запроса на странице 404."],
  sudo: ["Попробуйте получить права, которых контора никому не выдавала.", "Не находясь в поле ввода, наберите подряд sudo на клавиатуре."],
  footer_dot: ["Последний символ документа иногда важнее всего документа.", "В самом низу сайта нажмите на точку в подписи подвала."],
  leet: ["Встречаются числа, которые понимают только избранные.", "Сыграйте завершённый раунд со ставкой ровно 1337 ЛК."],
  error404: ["Даже касса иногда не находит строку.", "Сыграйте завершённый раунд со ставкой ровно 404 ЛК."],
  devil_dozen: ["Число и ставка должны совпасть в одном очень суеверном месте.", "В рулетке поставьте 13 ЛК ровно на число 13."],
  seed_luzbet: ["Свои люди оставляют узнаваемые подписи в протоколе честности.", "На странице «Честность» установите client seed: luzbet."],
  shake: ["Иногда бухгалтерии нужна физическая встряска.", "На телефоне разрешите доступ к датчику движения и потрясите устройство."],
  night_backup: ["Контора занята, когда нормальные люди спят.", "Откройте сайт с 03:00 до 03:10 по времени Кипра."],
  devtools: ["Признания хранятся там, куда редко заглядывают обычные посетители.", "Откройте консоль разработчика и выполните luzbet.confess()."],
  tv_word: ["У телевизора есть свои секреты, а у архива — контрольная фраза.", "Ищите слово дня в бегущей строке LuzBet TV; введите найденное слово в профиле."],
  archeologist: ["В этом архиве ни одна карточка не должна остаться пустой.", "Найдите все остальные позиции каталога: сайт, игры, эфир и полевой отчёт."],
  buh: ["Главбух — геймер старой школы. Его код помнит каждый, кто держал в руках приставку в 90-х.",
    "С клавиатуры компьютера (не в поле ввода) нажмите: ↑ ↑ ↓ ↓ ← → ← → B A. На телефоне не сработает."],
};
const RARE_GAME = {
  rare_crash_two: ["Крэш", "crash"], rare_dice_edge: ["Кубик", "dice"], rare_roulette_repeat: ["Рулетка", "roulette"],
  rare_hl_aces: ["Больше / Меньше", "higher_lower"],
  rare_roulette: ["Рулетка", "roulette"], rare_crash: ["Крэш", "crash"], rare_bj: ["Блэкджек", "blackjack"],
  rare_dice: ["Кубик", "dice"], rare_mines: ["Сапёр", "mines"],
  rare_plinko: ["Плинко", "plinko"], rare_hl: ["Больше / Меньше", "higher_lower"], rare_horse: ["Скачки", "horse"],
};

// Мандарины: номер места = индекс страницы (как MAND_ROUTES в newyear.js).
const MAND_PAGES = [["lobby", "Игры"], ["mines", "Минное поле бухгалтерии"], ["rating", "Рейтинг"], ["history", "История"], ["fairness", "Честность"], ["office", "Контора"],
  ["profile", "Профиль"], ["roulette", "Рулетка"], ["blackjack", "Блэкджек"], ["crash", "Крэш"], ["dice", "Кубик"]];

function mandarinsCard(m) {
  if (!m) return null;
  const mine = new Set(m.mine || []), n = mine.size, done = n >= 12;
  const nextPrize = (m.winners || []).length ? m.prize : m.first_prize;
  return h("section", { class: "card stack hunt-ny" },
    h("div", { class: "row between" }, h("h3", {}, "🍊 Мандарины"), h("b", { class: "num" }, n + " из 12")),
    h("p", { class: "muted" }, done
      ? "Вы собрали все 12 мандаринов — премия уже на счету."
      : `12 мандаринов спрятаны по одному на страницах ниже. Ищите оранжевый мандарин у левого или правого края страницы — он появляется не при каждом заходе, загляните ещё раз. Склад принимает не чаще раза в 15 секунд. За полный комплект — ${fmt(nextPrize)} ЛК` + ((m.winners || []).length ? "." : " первому, остальным — " + fmt(m.prize) + " ЛК.")),
    !m.season ? h("p", { class: "muted" }, "Сезон мандаринов сейчас закрыт.") : null,
    h("ul", { class: "hunt-ny-spots" }, MAND_PAGES.map(([route, label], i) => mine.has(i)
      ? h("li", { class: "got" }, "✅ " + label)
      : h("li", {}, h("a", { href: "#/" + route }, "🍊 " + label)))),
    (m.winners || []).length ? h("div", { class: "stack" }, h("b", {}, "Собрали все 12"),
      h("ol", { class: "hunt-leaders" }, m.winners.map((w) => h("li", {}, h("b", {}, w.name), h("span", { class: "muted num" }, "+" + fmt(w.prize) + " ЛК"))))) : null,
    (m.players || []).filter((p) => p.n < 12).length ? h("p", { class: "muted" }, "В процессе: " + m.players.filter((p) => p.n < 12).map((p) => `${p.name} — ${p.n}`).join(", ") + ".") : null);
}

const who = (x) => x.finders ? `Нашли: ${x.finders}` + (x.first ? ` · первым — ${x.first}` : "") : "Ещё никто не нашёл — будьте первым";

function eggCard(x) {
  const [soft, strong] = (x.hint ? [x.hint, null] : HINTS[x.id]) || ["Подсказка появится позже.", null];
  const strongEl = h("p", { class: "hunt-strong", hidden: true }, strong || "");
  const btn = strong && !x.mine ? h("button", { class: "btn ghost sm", type: "button", onclick: () => { strongEl.hidden = false; btn.remove(); } }, "Сильная подсказка") : null;
  if (x.mine && strong) strongEl.hidden = false;
  return h("li", { class: ["hunt-item", x.mine && "got"] },
    h("div", { class: "hunt-top" },
      h("b", {}, (x.mine ? "✅ " : "🥚 ") + x.title),
      h("span", { class: ["badge", x.mine ? "ok" : "gold"] }, (x.mine ? "получено +" : "премия ") + fmt(x.reward) + " ЛК")),
    h("p", { class: "hunt-hint" }, soft),
    strongEl,
    h("div", { class: "hunt-foot" }, h("span", { class: "muted" }, who(x)), btn));
}

function rareCard(x) {
  const [game, route] = RARE_GAME[x.id] || ["Игра", "lobby"];
  return h("li", { class: ["hunt-item", "hunt-rare", x.mine && "got"] },
    h("div", { class: "hunt-top" },
      h("b", {}, (x.mine ? "✅ " : "✨ ") + x.title),
      h("span", { class: ["badge", x.mine ? "ok" : "gold"] }, (x.mine ? "+" : "") + fmt(x.reward) + " ЛК")),
    x.hint ? h("p", { class: "hunt-hint" }, x.hint) : null,
    h("div", { class: "hunt-foot" }, h("a", { href: "#/" + route }, "Играть: " + game), h("span", { class: "muted" }, who(x))));
}

export async function mount(root, {app} = {}) {
  if(app) root.addEventListener("vault-found",()=>app.route(),{once:true});
  const body = h("div", { class: "stack" }, h("p", { class: "muted" }, "Сверяемся с архивом…"));
  root.append(h("div", { class: "container stack hunt" },
    h("div", { class: "game-head" }, h("div", {},
      h("div", { class: "eyebrow" }, "Охота за секретами конторы"), h("h1", {}, "Пасхалки"),
      h("p", { class: "muted" }, "На сайте спрятаны секреты. За каждую находку контора сразу платит премию, а имя нашедшего показывают на LuzBet TV. Каждую пасхалку можно получить один раз."))),
    body));
  let j;
  try { j = await rpc("rpc_egg_hunt"); } catch {
    body.replaceChildren(h("p", { class: "muted" }, "Архив временно недоступен. Загляните позже."));
    return;
  }
  const items = j.items || [];
  const archiveIds = new Set(Object.keys(clues).map(k=>"studio_"+k));
  const site = items.filter((x) => x.kind === "egg" && !archiveIds.has(x.id) && !["tv", "meta"].includes(x.section)), rare = items.filter((x) => x.kind === "rare");
  const night=site.filter(x=>isNightCase(x.id));
  const north=site.filter(x=>northPlans[x.id]);
  const eggs=site.filter(x=>!northPlans[x.id]&&!x.id.startsWith("vault_")&&!isNightCase(x.id));
  const vaults=site.filter(x=>x.id.startsWith("vault_"));
  const archive = items.filter(x=>archiveIds.has(x.id));
  const tv = items.filter((x) => x.section === 'tv'), metas = items.filter((x) => x.section === 'meta');
  const code = h('input', { class: 'input', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', 'aria-label': 'Код с телевизора', placeholder: 'Код с телевизора' });
  const codeStatus = h('p', { class: 'muted', role: 'status' });
  const codeButton = h('button', { class: 'btn', type: 'button', onclick: async () => {
    codeButton.disabled = true;
    try { const r = await submitTvCode(code.value); codeStatus.textContent = r?.fresh ? 'Инвентарный номер принят. Премия на счёте.' : r?.ok ? 'Номер уже зарегистрирован.' : 'Номер не принят или срок истёк.'; if (r?.fresh) { code.value = ''; await mountRefresh(); } }
    catch (e) { codeStatus.textContent = e.code === 'invalid_code' ? 'Номер не принят или срок истёк.' : 'Архив не отвечает. Повторите позже.'; }
    finally { codeButton.disabled = false; }
  } }, 'Проверить код');
  async function mountRefresh() { if (root.isConnected) { if(app) return app.route(); root.replaceChildren(); await mount(root); } }
  const pct = j.pool ? Math.round((j.earned / j.pool) * 100) : 0;
  body.replaceChildren(...[
    h("div", { class: "card hunt-progress" },
      h("div", {}, h("div", { class: "eyebrow" }, "Ваш прогресс"), h("b", { class: "num hunt-big" }, j.found + " из " + j.total)),
      h("div", {}, h("div", { class: "eyebrow" }, "Заработано"), h("b", { class: "num hunt-big" }, fmt(j.earned) + " из " + fmt(j.pool) + " ЛК")),
      h("div", { class: "hunt-bar", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": "Прогресс по премиям" },
        h("i", { style: { width: pct + "%" } }))),
    ...(north.length ? [h("section",{class:"card stack north-archive"},
      h("div",{class:"eyebrow"},"Северная станция · "+north.filter(x=>x.mine).length+" из "+north.length),
      h("h3",{},"Секретные планы"),
      h("p",{},"На столе выберите план и проверьте его бесплатно. Премия начисляется один раз за завершённый раунд с верным планом, независимо от выигрыша."),
      ["radar","polar"].map(game=>{
        const group=north.filter(x=>northPlans[x.id][0]===game);
        const title=game==="radar"?"Радар":"Полярная почта";
        return h("details",{},h("summary",{},title+" · "+group.filter(x=>x.mine).length+" из "+group.length),
          h("ul",{class:"hunt-list"},group.map(x=>{
            const card=eggCard(x), plan=northPlans[x.id][1];
            card.append(h("details",{},h("summary",{},"Показать ответ"),
              game==="radar"?"Начало луча №"+(plan[0]+1)+", ширина "+plan[1]+" из 8.":
                "Корабли по порядку посылок — "+plan.map(i=>i+1).join(" · ")));
            return card;
          })),h("a",{class:"btn",href:"#/"+game},"К столу · "+title+" ↗"));
      }))] : []),
    ...(night.length ? [h("section",{class:"card stack night-log"},
      h("div",{class:"eyebrow"},"Без ставок · "+night.filter(x=>x.mine).length+" из "+night.length),
      h("h3",{},"Ночная смена"),
      h("p",{},"В 06:00 ведущий обнаружил, что микрофон был выключен всю ночь. Найдите десять обрывков эфира и восстановите пароль студии. Искать можно в любое время."),
      h("button",{class:"btn",id:"night-journal"},"Журнал фрагментов · открыть студию"),
      h("details",{},h("summary",{},"Где искать записи"),h("ul",{class:"hunt-list"},night.map(eggCard))))] : []),
    ...(vaults.length ? [h("section",{class:"card stack"},
      h("div",{class:"eyebrow"},"Без ставок · "+vaults.filter(x=>x.mine).length+" из "+vaults.length),
      h("h3",{},"Тайники конторы"),h("p",{class:"muted"},"На сайте появились тайные кнопки. Ищите их по подсказкам, даже обычная надпись может открыть замок."),
      h("ul",{class:"hunt-list"},vaults.map(eggCard)))] : []),
    ...(archive.length ? [decoder(archive)] : []),
    h("section", { class: "card stack" },
      h("button", { class: "btn ghost sm", onclick: async () => {
        const allowed = await requestEggMotion();
        const { toast } = await import("../ui.js?v=2.9.1");
        toast(allowed ? "Датчик движения доступен. Дальше — внимательность." : "Доступ к датчику движения не получен.", allowed ? "ok" : "error");
      } }, "📱 Разрешить датчик движения на телефоне"),
      h("div", { class: "row between" }, h("h3", {}, "Секреты сайта"), h("b", { class: "num" }, eggs.filter((x) => x.mine).length + " из " + eggs.length)),
      h("ul", { class: "hunt-list" }, eggs.map(eggCard))),
    h("section", { class: "card stack" },
      h("div", { class: "row between" }, h("h3", {}, "Редкости в играх"), h("b", { class: "num" }, rare.filter((x) => x.mine).length + " из " + rare.length)),
      h("p", { class: "muted" }, "Часть редкостей выпадает примерно раз на 500 раундов. Другие отмечают особое сочетание уже выпавших результатов. Их проверяет сервер."),
      h("ul", { class: "hunt-list hunt-grid" }, rare.map(rareCard))),
    h('section', { class: 'card stack' }, h('h3', {}, 'Эфир'),
      h('p', { class: 'muted' }, 'Номер появляется на офисном телевизоре в рабочий день и принимается до конца дня по Никосии.'),
      h('div', { class: 'row' }, code, codeButton), codeStatus, h('ul', { class: 'hunt-list' }, tv.map(eggCard))),
    h('section', { class: 'card stack' }, h('h3', {}, 'Итоги раскопок'), h('ul', { class: 'hunt-list' }, metas.map(eggCard))),
    mandarinsCard(j.mandarins),
    (j.leaders || []).length ? h("section", { class: "card stack" },
      h("h3", {}, "Лучшие охотники"),
      h("ol", { class: "hunt-leaders" }, j.leaders.map((l) => h("li", {}, h("div", { class: "row" }, avatarWithFrame(l, "sm"), nameplate(l)), h("span", { class: "muted num" }, l.n + " · +" + fmt(l.sum) + " ЛК"))))) : null,
    h("p", { class: "muted hunt-note" }, "Говорят, контора прячет и другие секреты. Новые пасхалки появятся в этом списке, как только кто-нибудь проговорится.")].filter(Boolean));
}
