// Fleetfall's own naming: ships are named after stars, classes after
// constellations (see CLASS_FULL in cards.ts). Purely cosmetic — rename freely;
// cards are identified by id (S1, L1-01, C1 …), never by name.
//
// Names are handed out in card-definition order, so a given card keeps its name
// as long as the order in cards.ts doesn't change. 144 ships need 144 names.
export const STAR_NAMES: readonly string[] = [
    'Achernar', 'Acrux', 'Adhara', 'Albireo', 'Alcor', 'Alcyone', 'Aldebaran', 'Alderamin',
    'Algenib', 'Algieba', 'Algol', 'Alhena', 'Alioth', 'Alkaid', 'Almach', 'Alnair',
    'Alnilam', 'Alnitak', 'Alphard', 'Alphecca', 'Alpheratz', 'Altair', 'Aludra', 'Ankaa',
    'Antares', 'Arcturus', 'Arneb', 'Ascella', 'Atria', 'Avior', 'Bellatrix', 'Betelgeuse',
    'Canopus', 'Capella', 'Caph', 'Castor', 'Cebalrai', 'Deneb', 'Denebola', 'Diphda',
    'Dubhe', 'Elnath', 'Eltanin', 'Enif', 'Errai', 'Fomalhaut', 'Gacrux', 'Gienah',
    'Hadar', 'Hamal', 'Izar', 'Kochab', 'Markab', 'Megrez', 'Menkalinan', 'Menkar',
    'Menkent', 'Merak', 'Miaplacidus', 'Mimosa', 'Mintaka', 'Mirach', 'Mirfak', 'Mirzam',
    'Mizar', 'Nashira', 'Nunki', 'Phecda', 'Polaris', 'Pollux', 'Procyon', 'Rasalhague',
    'Regulus', 'Rigel', 'Rukbat', 'Sabik', 'Sadr', 'Saiph', 'Scheat', 'Schedar',
    'Shaula', 'Sheliak', 'Sirius', 'Spica', 'Suhail', 'Sulafat', 'Tarazed', 'Thuban',
    'Unukalhai', 'Vega', 'Wezen', 'Zaurak', 'Acamar', 'Adhafera', 'Alamak', 'Albaldah',
    'Alchiba', 'Alfirk', 'Algorab', 'Alkes', 'Alrescha', 'Alshain', 'Alya', 'Ancha',
    'Arkab', 'Atik', 'Azha', 'Biham', 'Celaeno', 'Chara', 'Chertan', 'Cursa',
    'Dabih', 'Electra', 'Furud', 'Gomeisa', 'Grumium', 'Heze', 'Homam', 'Kitalpha',
    'Lesath', 'Maia', 'Marfik', 'Matar', 'Mebsuta', 'Menkib', 'Merope', 'Muphrid',
    'Naos', 'Nihal', 'Okda', 'Phact', 'Pleione', 'Porrima', 'Propus', 'Rasalgethi',
    'Sadalmelik', 'Sadalsuud', 'Sarin', 'Segin', 'Sheratan', 'Skat', 'Syrma', 'Taygeta',
    'Tegmine', 'Tejat', 'Torcular', 'Vindemiatrix', 'Wasat', 'Zaniah', 'Zavijava', 'Zosma',
]
