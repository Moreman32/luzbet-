export const titles={roulette:'Рулетка',blackjack:'Блэкджек',crash:'Краш',dice:'Кости',mines:'Мины',higher_lower:'Выше или ниже',plinko:'Плинко',horse:'Скачки',keno:'Кено',coins:'Совет директоров'}
export function policy(c,game){
 const rows=Object.values(c.pool||{}).filter(p=>p.balance>0)
 if(!rows.length||rows.some(p=>!p.allowed?.includes(game)))return 0
 return Math.min(...rows.map(p=>p.limit))
}
