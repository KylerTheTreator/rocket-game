// The mission menu: one card per level, then one per minigame (to play them directly).
export function buildMenu(doc, levels, onPick, minigames = [], onPickMinigame = () => {}) {
  const menu = doc.getElementById('menu');
  const addCard = (item, key, onClick) => {
    const card = doc.createElement('div');
    card.className = 'card';
    card.dataset[key] = item.id;
    const title = doc.createElement('b'), blurb = doc.createElement('span');
    title.textContent = item.title;
    blurb.textContent = item.blurb;
    card.append(title, blurb);
    card.addEventListener('click', () => onClick(item));
    menu.append(card);
  };
  for (const level of levels) addCard(level, 'level', onPick);
  if (minigames.length) {
    const heading = doc.createElement('p');
    heading.className = 'section';
    heading.textContent = 'Minigames';
    menu.append(heading);
    for (const game of minigames) addCard(game, 'minigame', onPickMinigame);
  }
}
