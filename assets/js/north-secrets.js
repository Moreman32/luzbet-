// Display and rehearsal only. The database checks the final round independently.
export const northPlans = {
  north_beacon: ["radar", [0,1], "Одинокий маяк"],
  north_midnight: ["radar", [7,2], "За полночь"],
  north_dawn: ["radar", [2,4], "Восход"],
  north_south: ["radar", [4,1], "Южный полюс"],
  north_west: ["radar", [6,2], "Западный ветер"],
  north_bridge: ["polar", [0,2,4], "Мост"],
  north_echo: ["polar", [0,4,0], "Обратный адрес"],
  north_center: ["polar", [2,2,2], "Центр тяжести"],
  north_down: ["polar", [2,1,0], "Обратный отсчёт"],
  north_pier: ["polar", [1,3,1], "Чётный причал"],
};

export function rehearse(game,plan) {
  const match=Object.values(northPlans).find(([g,p])=>g===game && p.join()===plan.join());
  return match ? "Совпадение! «"+match[2]+"». Для премии завершите раунд с этим планом." :
    "Такого плана в архиве нет. Попробуйте другую комбинацию.";
}
