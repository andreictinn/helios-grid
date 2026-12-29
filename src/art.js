export const EMPTY_TILE_IMG = './assets/empty_tile.jpg';

export const BUILDING_IMAGES = {
  lumber_camp: './assets/lumber_camp.jpg',
  quarry: './assets/quarry.jpg',
  temple: './assets/temple.svg',
  aqueduct: './assets/aqueduct.jpg',
  agora: './assets/agora.svg',
  oracle: './assets/oracle.svg',
};

export function renderColossusArt(stage) {
  const imgSrc =
    stage >= 3
      ? './assets/colossus_3.jpg'
      : stage === 2
        ? './assets/colossus_2.jpg'
        : './assets/colossus_1.jpg';
  const blueprintClass = stage === 0 ? ' colossus-blueprint' : '';
  const caption =
    stage === 0
      ? 'Harbor Foundations'
      : stage === 1
        ? 'Stage I — Marble Pedestal'
        : stage === 2
          ? 'Stage II — Bronze Frame'
          : 'Stage III — Sun Crown Complete';

  return `
    <div class="colossus-frame">
      <img src="${imgSrc}" alt="${caption}" class="colossus-img${blueprintClass}" />
      <span class="colossus-caption">${caption}</span>
    </div>
  `;
}
