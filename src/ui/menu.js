// The mission menu: one card per level, then one per minigame (to play them directly).
// Continue and Restart, shown once a mission has been started so opening the menu never costs you
// your flight. Restart asks first. Returns a function that updates them; call it when the menu opens.
export function attachResume(doc, app) {
  const $ = id => doc.getElementById(id);
  const show = (id, on) => { $(id).style.display = on ? '' : 'none'; };
  const askNo = () => { show('restart', true); show('sure', false); };
  $('continue').addEventListener('click', () => app.setMenu(false));
  $('restart').addEventListener('click', () => { show('restart', false); show('sure', true); });
  $('sureNo').addEventListener('click', askNo);
  $('sureYes').addEventListener('click', () => { app.restart(); app.setMenu(false); });
  return () => {
    askNo();
    show('resume', app.inProgress);
    if (app.inProgress) $('continueText').textContent = 'Back to ' + app.level.title;
  };
}

export function buildMenu(doc, levels, onPick, minigames = [], onPickMinigame = () => {}, onLab = null) {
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
  if (onLab) {
    const heading = doc.createElement('p');
    heading.className = 'section'; heading.textContent = 'Tools';
    menu.append(heading);
    addCard({ id: 'lab', title: 'Test lab', blurb: 'Change the game\'s numbers, jump anywhere, and try out re-entries.' }, 'tool', onLab);
  }
}
