// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
import referencia from '../assets/copos/perfil-petg.json' with { type: 'json' };
import kobra from '../assets/fatiador/projeto-kobra-x.json' with { type: 'json' };

const POR_FILAMENTO = new Set(kobra.porFilamento);

// Preset oficial Kobra X/PETG com processo de copos; sempre clona os vetores,
// pois as cores de um arquivo não podem mudar a exportação seguinte.
// material: 'PETG' (padrão do preset) ou 'PLA' (troca só os ajustes de filamento pelos do PLA da Kobra X).
export function perfilCopo(cores, material = 'PETG') {
  const perfil = structuredClone(referencia);
  const numero = cores.length;
  if (material === 'PLA') {
    for (const chave of kobra.porFilamento) {
      const valor = kobra.materiais.PLA[chave];
      if (Array.isArray(valor)) perfil[chave] = [valor[0]];
    }
  }
  for (const [chave, valor] of Object.entries(perfil)) {
    if ((chave.startsWith('filament_') || POR_FILAMENTO.has(chave)) && Array.isArray(valor)) perfil[chave] = cores.map((_cor, i) => valor[i] ?? valor[0]);
  }
  perfil.filament_colour = [...cores];
  perfil.filament_colour_info = [...cores]; // bolinhas da lista de filamentos na janela do Anycubic
  perfil.filament_map = cores.map((_c, i) => String(i + 1));
  perfil.flush_volumes_chan_multipliers = cores.map(() => '1');
  perfil.flush_volumes_vector = Array(numero * 2).fill('140');
  perfil.flush_volumes_matrix = cores.flatMap((_c, i) => cores.map((_d, j) => i === j ? '0' : '280'));
  return perfil;
}
