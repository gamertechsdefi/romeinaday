/**
 * What there is to know about each monument, and how to look at it. Ids match
 * data/footprints.ts, plus "aqueducts". The order is the guided tour's: a
 * loop from the Capitol through the centre, out to the baths and the
 * aqueducts, and back by the Campus Martius.
 */

export type Landmark = {
  id: string;
  latin: string;
  english: string;
  built: string;
  builder: string;
  /** Two or three short paragraphs. */
  story: string[];
  /**
   * How to frame it: the direction the camera looks from (x east, z south),
   * how far back, and how high (radians above the horizon). Defaults suit
   * most monuments: from the south-west, a little above.
   */
  view?: { from?: [number, number]; distance?: number; elevation?: number };
  /** An explicit camera, for monuments with no footprint. */
  camera?: {
    position: [number, number, number];
    target: [number, number, number];
  };
};

export const LANDMARKS: Landmark[] = [
  {
    id: "capitolium",
    latin: "Capitolium",
    english: "The Capitol",
    built: "509 BC, rebuilt AD 82",
    builder: "The first consuls; rebuilt by Domitian",
    story: [
      "The Temple of Jupiter Best and Greatest, shared with Juno and Minerva, was the most sacred building in Rome. Tradition dated it to the first year of the Republic. Fire destroyed it three times, and each time it rose again on the old foundations.",
      "Domitian's rebuilding gave it a roof of gilded bronze tiles that caught the sun across the city. Every triumphal procession ended here, with the general climbing to sacrifice to Jupiter.",
      "On the northern summit, the Arx, stood the Temple of Juno Moneta. The mint beside it gave us the word money.",
    ],
    view: { from: [0.55, 0.85], distance: 330 },
  },
  {
    id: "forum",
    latin: "Forum Romanum",
    english: "The Roman Forum",
    built: "7th century BC onwards",
    builder: "Kings, the Republic and the emperors",
    story: [
      "A marshy valley between the hills, drained by the great sewer, became the meeting place of Rome. For a thousand years elections, trials, speeches and funerals happened here.",
      "Round the square stand the Senate House, rebuilt in brick by Diocletian after a fire, the Rostra where orators spoke, the Basilicas Julia and Aemilia, and the round Temple of Vesta, where the Vestal Virgins kept a flame that must never go out.",
      "At the eastern end rises the newest giant: the Basilica of Maxentius, finished by Constantine after he defeated Maxentius in AD 312.",
    ],
    view: { from: [-0.92, 0.4], distance: 360, elevation: 0.42 },
  },
  {
    id: "fora",
    latin: "Fora Imperatorum",
    english: "The Imperial Fora",
    built: "46 BC to AD 113",
    builder: "Caesar, Augustus, Vespasian, Nerva and Trajan",
    story: [
      "As the old Forum grew too small, emperor after emperor added a new one beside it: colonnaded squares, each closed by a temple. Augustus built a 33-metre firewall to shield his from the crowded Subura.",
      "Trajan's, the last and largest, was designed by Apollodorus of Damascus and paid for with Dacian gold. Its column, 100 Roman feet tall, is wrapped in a spiral of carvings telling the story of the war.",
      "A generation after AD 320, the visiting emperor Constantius II stood in Trajan's forum and declared it beyond imitation.",
    ],
    view: { from: [0.6, 0.8], distance: 380, elevation: 0.5 },
  },
  {
    id: "palatine",
    latin: "Palatium",
    english: "The Palatine",
    built: "AD 81–92, enlarged to AD 203",
    builder: "Domitian, by his architect Rabirius",
    story: [
      "Romulus founded the city on this hill, and Augustus chose to live on it. Domitian covered its summit with a palace so vast that its name, Palatium, became our word palace.",
      "There is a throne room for audiences, banqueting halls round fountain courts, the emperor's private house, and even a sunken garden in the shape of a stadium.",
      "Septimius Severus pushed the palace out over the Circus on giant arches, and fronted it with the Septizodium, a three-storey screen of columns that greeted travellers arriving on the Appian Way.",
    ],
    view: { from: [-0.44, -0.9], distance: 480, elevation: 0.5 },
  },
  {
    id: "circus",
    latin: "Circus Maximus",
    english: "Circus Maximus",
    built: "6th century BC, rebuilt AD 103",
    builder: "The kings; rebuilt by Trajan, embellished by Constantine",
    story: [
      "The oldest and largest venue in Rome: a 600-metre racetrack in the valley between the Palatine and the Aventine, with seats for perhaps 150,000.",
      "Four teams, the Reds, Whites, Greens and Blues, raced chariots seven laps round the central barrier. Fans were fanatical, and riots were not unknown.",
      "On the barrier stands an Egyptian obelisk of Ramesses II, brought from Heliopolis by Augustus. It stands today in the Piazza del Popolo.",
    ],
    view: { from: [-0.45, 0.89], distance: 520, elevation: 0.45 },
  },
  {
    id: "colosseum",
    latin: "Amphitheatrum Flavium",
    english: "The Colosseum",
    built: "AD 70–80",
    builder: "Vespasian and Titus",
    story: [
      "Vespasian built it on the site of Nero's private lake, giving back to the people land the tyrant had taken. Titus opened it in AD 80 with a hundred days of games.",
      "Some 50,000 spectators entered by 80 numbered arches and were seated by rank, senators at the front and women and the poor at the top. Sailors of the fleet worked a vast awning against the sun.",
      "Beside it towered a 30-metre bronze statue, the Colossus, from which the building would later take its name. The Arch of Constantine, dedicated in AD 315, stands at its south-west.",
    ],
  },
  {
    id: "ludus",
    latin: "Ludus Magnus",
    english: "The Great Gladiator School",
    built: "c. AD 90, rebuilt c. AD 110",
    builder: "Domitian; rebuilt by Trajan",
    story: [
      "The largest of the four imperial schools for gladiators stands beside the Colosseum, and a tunnel runs from it into the amphitheatre's underground. The men who fight in the games live, eat and train here.",
      "Round a courtyard, porticoes on two floors open onto some 130 small cells. In the middle is a practice arena, an oval about 63 by 42 metres, with seats for some 3,000 who come to watch the training. A fountain fills each corner of the courtyard.",
      "Recruits learn under a trainer, the doctor, striking at a wooden post, the palus, with a wooden sword. Constantine has no love for the games, and in AD 325 he will issue an edict against them; but the games will go on in Rome for another century.",
    ],
    view: { from: [-0.5, -0.86], distance: 220, elevation: 0.5 },
  },
  {
    id: "venus-roma",
    latin: "Templum Veneris et Romae",
    english: "Temple of Venus and Rome",
    built: "AD 121–141, rebuilt after 307",
    builder: "Hadrian; restored by Maxentius",
    story: [
      "The largest temple in Rome, designed by the emperor Hadrian himself. Two goddesses sit back to back in two vaulted halls: Venus, mother of the Roman people, and Roma, the city made divine.",
      "The story goes that the architect Apollodorus mocked Hadrian's design, saying the seated goddesses would bang their heads on the roof if they stood up. He paid for the joke with exile, and later his life.",
      "Fire gutted it in AD 307. Maxentius rebuilt it, and the gilded roof gleams again.",
    ],
  },
  {
    id: "claudius",
    latin: "Templum Divi Claudii",
    english: "Temple of the Deified Claudius",
    built: "AD 54–c. 75",
    builder: "Agrippina; completed by Vespasian",
    story: [
      "When Claudius died, probably poisoned, his widow Agrippina began a temple to him as a god on the Caelian Hill. Her son Nero tore much of it down to make a fountain for his Golden House.",
      "Vespasian finished it on a vast terrace, 180 by 200 metres, raised on arches. The aqueduct arches of Nero still end at its corner.",
    ],
  },
  {
    id: "caracalla",
    latin: "Thermae Antoninianae",
    english: "Baths of Caracalla",
    built: "AD 212–216",
    builder: "Caracalla",
    story: [
      "Bathing was a daily ritual and a social one. These baths could take some 1,600 bathers at a time, in a park with gardens, running tracks and two libraries.",
      "Bathers moved from the hot domed caldarium, through the warm tepidarium, to the vast vaulted frigidarium and the open-air swimming pool. Furnaces below were fed by tons of wood a day.",
    ],
  },
  {
    id: "aqueducts",
    latin: "Aqua Claudia · Arcus Neroniani",
    english: "The Aqueducts",
    built: "AD 38–52, branch c. AD 64",
    builder: "Caligula and Claudius; branch by Nero",
    story: [
      "Eleven aqueducts brought Rome more water than any city would have again for centuries. The Aqua Claudia ran 69 kilometres from springs in the hills, the last stretch on arches up to 28 metres tall.",
      "It enters the city over the Porta Maggiore, together with the Anio Novus in a second channel above it. From there Nero's branch carries water across the Caelian on arches of brick.",
    ],
    camera: { position: [3000, 110, 700], target: [2350, 30, 150] },
  },
  {
    id: "diocletian",
    latin: "Thermae Diocletiani",
    english: "Baths of Diocletian",
    built: "AD 298–306",
    builder: "Maximian, in Diocletian's name",
    story: [
      "The largest baths ever built in Rome, for up to 3,000 bathers at once, raised for the crowded northern quarters of the city.",
      "Their great vaulted hall survives almost intact: Michelangelo turned it into the church of Santa Maria degli Angeli in 1563.",
    ],
  },
  {
    id: "castra",
    latin: "Castra Praetoria",
    english: "The Praetorian Camp",
    built: "AD 23",
    builder: "Sejanus, for Tiberius",
    story: [
      "Barracks for the Praetorian Guard, the emperor's bodyguard. They made and unmade emperors; in AD 193 they murdered one and sold the throne to the highest bidder.",
      "After his victory at the Milvian Bridge in AD 312, Constantine disbanded the Guard for good and pulled down the camp's inner wall. In AD 320 the barracks stand empty.",
    ],
  },
  {
    id: "pantheon",
    latin: "Pantheon",
    english: "The Pantheon",
    built: "AD 113–125",
    builder: "Hadrian, on the site of Agrippa's temple",
    story: [
      "A temple to all the gods. Hadrian kept the name of the first builder on the porch: M. Agrippa, consul for the third time, made this.",
      "Inside, the dome spans 43 metres, exactly as high as it is wide, so a perfect sphere would fit within. It is still the largest unreinforced concrete dome in the world.",
      "The only light falls through the oculus, a nine-metre opening to the sky. Outside, the dome is covered in gilded bronze tiles.",
    ],
    view: { from: [-0.5, -0.86], distance: 260, elevation: 0.4 },
  },
  {
    id: "augustus",
    latin: "Mausoleum Augusti",
    english: "Mausoleum of Augustus",
    built: "28 BC",
    builder: "Augustus",
    story: [
      "Freshly victorious over Antony and Cleopatra, the young Octavian built himself a dynastic tomb: a great drum, 87 metres across, planted with cypresses and crowned by his statue in bronze.",
      "He was laid here in AD 14. Bronze tablets at the door carried his own account of his deeds, and two obelisks flanked the entrance.",
    ],
  },
  {
    id: "stadium",
    latin: "Stadium Domitiani",
    english: "Stadium of Domitian",
    built: "AD 86",
    builder: "Domitian",
    story: [
      "Built for Greek-style athletic contests rather than chariot races, with seats for some 20,000.",
      "The city later grew into its seating, and its shape survives exactly as the Piazza Navona.",
    ],
  },
  {
    id: "pompey",
    latin: "Theatrum Pompeii",
    english: "Theatre of Pompey",
    built: "55 BC",
    builder: "Pompey the Great",
    story: [
      "Rome's first permanent theatre. Permanent theatres were thought corrupting, so Pompey put a temple to Venus at the top of the seating and called the seats its steps.",
      "Behind the stage a great garden portico led to a meeting hall, the Curia of Pompey. There, on the Ides of March 44 BC, Julius Caesar was stabbed to death.",
    ],
  },
  {
    id: "marcellus",
    latin: "Theatrum Marcelli",
    english: "Theatre of Marcellus",
    built: "13–11 BC",
    builder: "Augustus, for his nephew Marcellus",
    story: [
      "Begun by Julius Caesar and finished by Augustus, who named it for his nephew and heir Marcellus, dead at nineteen.",
      "Its arcades of travertine, with the orders stacked one over another, were the model the Colosseum followed. Later its arches held a medieval fortress, and its top storeys are still lived in today.",
    ],
  },
  {
    id: "hadrian",
    latin: "Mausoleum Hadriani",
    english: "Mausoleum of Hadrian",
    built: "AD 134–139",
    builder: "Hadrian; completed by Antoninus Pius",
    story: [
      "With Augustus's tomb full, Hadrian built his own across the Tiber, and a new bridge, the Pons Aelius, to reach it.",
      "Emperors down to Caracalla were laid here. Its drum later became a fortress and papal refuge, the Castel Sant'Angelo.",
    ],
    view: { from: [0.75, -0.65], distance: 300 },
  },
];

export const LANDMARK_BY_ID = new Map(LANDMARKS.map((l) => [l.id, l]));
