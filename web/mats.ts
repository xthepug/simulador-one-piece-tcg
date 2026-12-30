/** Capturas del anime en web/tapetes: nombre y altura (%) que se encuadra, porque el tapete es mucho mas apaisado que la imagen. */
export const MATS: Record<string, [name: string, y: number]> = {
  'sombrero-paja': ['Sombrero de paja', 50], zoro: ['Zoro', 45], 'luffy-nubes': ['Luffy en las nubes', 25], yamato: ['Yamato', 42], barbanegra: ['Barbanegra', 40], atardecer: ['Atardecer', 50], onigashima: ['Tormenta en Onigashima', 75],
  'gear-5': ['Gear 5', 55], 'gear-5-cielo': ['Gear 5 en el cielo', 25], shanks: ['Shanks', 5], enma: ['Zoro y Enma', 35], 'se-busca': ['Se busca', 30], 'luffy-ocaso': ['Cielo de ocaso', 20], flores: ['Colina de flores', 10],
}
export const matUrl = (id: string) => `/web/tapetes/${id}.jpg`
export const matCss = (id: string) => `center ${MATS[id][1]}% / cover url("${matUrl(id)}")`
