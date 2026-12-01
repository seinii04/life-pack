// Pipeline configuration. Taxa are referenced by scientific name and resolved to
// iNaturalist taxon IDs at run time, so no IDs are guessed by hand.

/** Taxonomic groups used for global "most observed" candidate lists, with quotas
 *  (number of species that must pass the quality filters: Japanese name + reusable photo). */
export const GLOBAL_SOURCES = [
  { name: 'Mammalia', rank: 'class', quota: 240 },
  { name: 'Aves', rank: 'class', quota: 330 },
  { name: 'Reptilia', rank: 'class', quota: 140 },
  { name: 'Amphibia', rank: 'class', quota: 100 },
  { name: 'Actinopterygii', rank: 'class', quota: 170 },
  { name: 'Elasmobranchii', rank: 'subclass', quota: 50 },
  { name: 'Insecta', rank: 'class', quota: 260 },
  { name: 'Arachnida', rank: 'class', quota: 50 },
  { name: 'Mollusca', rank: 'phylum', quota: 90 },
  { name: 'Malacostraca', rank: 'class', quota: 55 },
  { name: 'Cnidaria', rank: 'phylum', quota: 35 },
  { name: 'Echinodermata', rank: 'phylum', quota: 30 },
  { name: 'Myriapoda', rank: 'subphylum', quota: 12 },
];

/** Broad buckets used for regional candidate lists */
export const REGION_GROUPS = {
  mammals: ['Mammalia'],
  birds: ['Aves'],
  reptiles: ['Reptilia'],
  amphibians: ['Amphibia'],
  fish: ['Actinopterygii', 'Elasmobranchii'],
  insects: ['Insecta'],
  inverts: ['Arachnida', 'Mollusca', 'Malacostraca', 'Cnidaria', 'Echinodermata'],
};

export const PLACES = {
  continents: {
    africa: 97392,
    asia: 97395,
    europe: 97391,
    northAmerica: 97394,
    southAmerica: 97389,
    oceania: 97393,
  },
  japan: [6737],
  // Antarctic & sub-Antarctic + high Arctic places (iNaturalist place IDs, looked up via /v1/places/autocomplete)
  antarctic: [120492, 67583, 117909, 132228],
  arctic: [7353, 7704, 13335, 522],
  // Tropical rainforest regions / protected areas
  rainforest: [53172, 68650, 68640, 191493, 68745, 175727, 141387],
};

/** Regional candidate lists: [placeKey, {bucket: count}] */
export const REGIONAL_SOURCES = [
  { key: 'japan', places: PLACES.japan, take: { mammals: 45, birds: 130, reptiles: 30, amphibians: 35, fish: 90, insects: 140, inverts: 70 } },
  { key: 'japanEndemic', places: PLACES.japan, endemic: true, take: { mammals: 25, birds: 15, reptiles: 25, amphibians: 30, fish: 15, insects: 40, inverts: 15 } },
  { key: 'africa', places: [PLACES.continents.africa], take: { mammals: 70, birds: 90, reptiles: 35, amphibians: 15, fish: 15, insects: 35, inverts: 15 } },
  { key: 'rainforest', places: PLACES.rainforest, take: { mammals: 45, birds: 70, reptiles: 35, amphibians: 35, fish: 10, insects: 50, inverts: 15 } },
  { key: 'polar', places: [...PLACES.antarctic, ...PLACES.arctic], take: { mammals: 30, birds: 45, fish: 12, inverts: 12, insects: 5 } },
];

/** Deep-sea taxa (families / genera whose members live predominantly below ~200 m).
 *  Selection is editorial; membership in the pack is by taxonomy only. */
export const DEEP_SEA_TAXA = [
  ['Stomiidae', 'family'], ['Sternoptychidae', 'family'], ['Myctophidae', 'family'], ['Macrouridae', 'family'],
  ['Alepocephalidae', 'family'], ['Anoplogastridae', 'family'], ['Eurypharyngidae', 'family'], ['Saccopharyngidae', 'family'],
  ['Melanocetidae', 'family'], ['Oneirodidae', 'family'], ['Ceratiidae', 'family'], ['Linophrynidae', 'family'],
  ['Himantolophidae', 'family'], ['Chiasmodontidae', 'family'], ['Opisthoproctidae', 'family'], ['Ipnopidae', 'family'],
  ['Chlamydoselachidae', 'family'], ['Mitsukurinidae', 'family'], ['Somniosidae', 'family'], ['Etmopteridae', 'family'],
  ['Dalatiidae', 'family'], ['Chimaeridae', 'family'], ['Rhinochimaeridae', 'family'], ['Vampyroteuthidae', 'family'],
  ['Opisthoteuthidae', 'family'], ['Cirroteuthidae', 'family'], ['Architeuthidae', 'family'], ['Histioteuthidae', 'family'],
  ['Cranchiidae', 'family'], ['Bathynomus', 'genus'], ['Siboglinidae', 'family'], ['Trachichthyidae', 'family'],
  ['Hexanchidae', 'family'], ['Regalecidae', 'family'], ['Zeniontidae', 'family'], ['Oreosomatidae', 'family'],
  ['Moridae', 'family'], ['Bathysauridae', 'family'], ['Halosauridae', 'family'], ['Notacanthidae', 'family'],
  ['Synaphobranchidae', 'family'], ['Nettastomatidae', 'family'], ['Psychrolutidae', 'family'], ['Liparidae', 'family'],
  ['Zoarcidae', 'family'], ['Anarhichadidae', 'family'], ['Lithodidae', 'family'], ['Macrocheira', 'genus'],
  ['Pennatuloidea', 'superfamily'], ['Benthodytes', 'genus'], ['Scotoplanes', 'genus'], ['Enypniastes', 'genus'],
  ['Pyrosomatidae', 'family'], ['Gigantocypris', 'genus'], ['Polycheles', 'genus'],
];
/** Families above that also contain many shallow-water species: only include a species
 *  from these when it is NOT commonly observed by divers/tidepoolers (checked in build). */
export const DEEP_SEA_MIXED = ['Psychrolutidae', 'Liparidae', 'Zoarcidae', 'Anarhichadidae', 'Lithodidae', 'Hexanchidae', 'Moridae', 'Trachichthyidae', 'Pennatuloidea'];

/** Complete-set achievements: all species of the taxon present in the dataset. */
export const SET_TAXA = [
  { name: 'Felidae', rank: 'family', label: 'ネコ科' },
  { name: 'Ursidae', rank: 'family', label: 'クマ科' },
  { name: 'Spheniscidae', rank: 'family', label: 'ペンギン' },
  { name: 'Selachii', rank: 'infraclass', label: 'サメ', top: 60 },
  { name: 'Canidae', rank: 'family', label: 'イヌ科', top: 40 },
  { name: 'Hominidae', rank: 'family', label: 'ヒト科', top: 10 },
  { name: 'Cetacea', rank: 'infraorder', label: 'クジラ・イルカ', top: 50 },
  { name: 'Strigiformes', rank: 'order', label: 'フクロウ', top: 45 },
  { name: 'Psittaciformes', rank: 'order', label: 'インコ・オウム', top: 45 },
  { name: 'Lucanidae', rank: 'family', label: 'クワガタムシ', top: 30 },
  { name: 'Dynastinae', rank: 'subfamily', label: 'カブトムシ', top: 25 },
  { name: 'Papilionidae', rank: 'family', label: 'アゲハチョウ', top: 45 },
  { name: 'Testudines', rank: 'order', label: 'カメ', top: 45 },
  { name: 'Crocodylia', rank: 'order', label: 'ワニ', top: 20 },
  { name: 'Primates', rank: 'order', label: '霊長類', top: 60 },
  { name: 'Octopoda', rank: 'order', label: 'タコ', top: 20 },
];

/** "珍しい生き物" pack: editorially selected species notable for unusual morphology,
 *  ecology or an isolated position in the tree of life ("living fossils"). */
export const RARE_PICKS = [
  'Ornithorhynchus anatinus', 'Tachyglossus aculeatus', 'Daubentonia madagascariensis', 'Okapia johnstoni',
  'Ambystoma mexicanum', 'Latimeria chalumnae', 'Sphenodon punctatus', 'Strigops habroptilus', 'Balaeniceps rex',
  'Smutsia temminckii', 'Manis pentadactyla', 'Orycteropus afer', 'Heterocephalus glaber', 'Opisthocomus hoazin',
  'Apteryx mantelli', 'Carlito syrichta', 'Nasalis larvatus', 'Ailuropoda melanoleuca', 'Ailurus fulgens',
  'Chlamydoselachus anguineus', 'Mitsukurina owstoni', 'Vampyroteuthis infernalis', 'Andrias japonicus',
  'Proteus anguinus', 'Phyllopteryx taeniolatus', 'Phycodurus eques', 'Moloch horridus', 'Chlamydosaurus kingii',
  'Choeropsis liberiensis', 'Solenodon paradoxus', 'Chrysocyon brachyurus', 'Babyrousa celebensis',
  'Odontodactylus scyllarus', 'Birgus latro', 'Macrocheira kaempferi', 'Limulus polyphemus', 'Tachypleus tridentatus',
  'Nautilus pompilius', 'Glaucus atlanticus', 'Hapalochlaena lunulata', 'Thaumoctopus mimicus', 'Psychrolutes marcidus',
  'Mola mola', 'Regalecus glesne', 'Gavialis gangeticus', 'Chelus fimbriata', 'Carettochelys insculpta',
  'Varanus komodoensis', 'Amblyrhynchus cristatus', 'Nasikabatrachus sahyadrensis', 'Hyalinobatrachium fleischmanni',
  'Astylosternus robustus', 'Goliathus goliatus', 'Attacus atlas', 'Hymenopus coronatus',
  'Trachelophorus giraffa', 'Dynastes hercules', 'Ornithoptera alexandrae', 'Maratus volans', 'Monodon monoceros',
  'Dugong dugon', 'Condylura cristata', 'Cryptoprocta ferox', 'Galeopterus variegatus', 'Nycticebus coucang',
  'Gypaetus barbatus', 'Pharomachrus mocinno', 'Harpia harpyja', 'Rhynochetos jubatus', 'Menura novaehollandiae',
  'Paradisaea apoda', 'Gallirallus okinawae', 'Pentalagus furnessi', 'Nipponia nippon', 'Dendrolagus lumholtzi',
  'Tarsius tarsier', 'Phascolarctos cinereus', 'Lasiorhinus latifrons', 'Sarcophilus harrisii', 'Myrmecophaga tridactyla',
  'Bradypus variegatus', 'Hippocampus bargibanti', 'Eurypharynx pelecanoides', 'Architeuthis dux', 'Anoplogaster cornuta',
  'Macropinna microstoma', 'Melanocetus johnsonii', 'Lepidosiren paradoxa', 'Protopterus annectens', 'Atelopus zeteki',
  'Rhinoderma darwinii', 'Dermophis mexicanus', 'Calyptocephalella gayi', 'Pelecanus crispus', 'Casuarius casuarius',
  'Aptenodytes forsteri', 'Odobenus rosmarus', 'Ursus maritimus', 'Rhinopithecus roxellana', 'Pongo abelii',
  'Saiga tatarica', 'Galegeeska rufescens', 'Tragelaphus eurycerus', 'Dendrobates tinctorius', 'Phyllobates terribilis',
];

export const MIN_JAPAN_OBS = 10;
export const ALLOWED_LICENSES = ['cc0', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'];
