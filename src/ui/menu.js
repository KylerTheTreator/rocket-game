// The mission menu: one card per level.
export function buildMenu(doc, levels, onPick) {
  const menu = doc.getElementById('menu');
  for (const level of levels) {
    const card = doc.createElement('div');
    card.className = 'card';
    card.dataset.level = level.id;
    const title = doc.createElement('b'), blurb = doc.createElement('span');
    title.textContent = level.title;
    blurb.textContent = level.blurb;
    card.append(title, blurb);
    card.addEventListener('click', () => onPick(level));
    menu.append(card);
  }
}
