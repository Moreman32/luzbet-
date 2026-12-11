// Pure helpers shared by the hunt and LuzBet TV. No DOM, storage or RPC dependencies.
export function sudoNext(buffer, key, typing = false) {
  if (typing || !/^[a-z]$/i.test(String(key))) return "";
  return (String(buffer) + String(key).toLowerCase()).slice(-4);
}
export const missingRoute = (route, routes) => !Object.hasOwn(routes, route);
export function eggRank(found, total = 26) {
  if (found >= total) return "Главный археолог конторы";
  if (found >= 18) return "Хранитель запасников";
  if (found >= 10) return "Старший смотритель архива";
  if (found >= 5) return "Младший раскопщик";
  if (found >= 1) return "Стажёр-археолог";
  return "Без допуска к раскопкам";
}
export const canAdvanceBanner = (current, busy) => !current && !busy;
export function nextBanner(current, queue, busy) {
  if (!canAdvanceBanner(current, busy) || !queue.length) return null;
  return queue[0];
}
