/* Card data. Paraphrased; the printed cards win any argument.
   Options: n label, k kind, i icon, f OpenStreetMap filter ({b} = search box), d miles, s sizes (S/M/L) */
const poi=(n,i,f,x)=>({n,i,f,k:'poi',...x});
const PLACES=[
 poi('Commercial airport','airport','nwr[aeroway=aerodrome][iata]'),poi('Mountain','mountain','node[natural=peak][name]'),poi('Park','park','nwr[leisure=park][name]'),
 poi('Amusement park','ferris','nwr[tourism=theme_park]'),poi('Zoo','zoo','nwr[tourism=zoo]'),poi('Aquarium','aquarium','nwr[tourism=aquarium]'),
 poi('Golf course','golf','nwr[leisure=golf_course]'),poi('Museum','museum','nwr[tourism=museum]'),poi('Movie theater','cinema','nwr[amenity=cinema]'),
 poi('Hospital','hospital','nwr[amenity=hospital]'),poi('Library','library','nwr[amenity=library]'),poi('Foreign consulate','consulate','nwr[office=diplomatic][diplomatic=consulate]')];
const place=(n,x)=>({...PLACES.find(p=>p.n===n),...x});
const STATION='nwr[railway~"^(station|halt)$"]';
const line=(n,i,f)=>({n,i,f,k:'line'}),div=(n,z)=>({n,i:'region',z,k:'area'}),note=(n,i,s)=>({n,i,s,k:'note'});
const QUESTIONS=[
 {id:'radar',name:'Radar',c:'#ff5a4e',cost:'Draw 2, keep 1',ask:'Are you within this distance of me?',how:'Tap where the seekers are, then enter the answer. Yes keeps the circle, no greys it out.',
  opts:[.25,.5,1,3,5,10,25,50,100].map(d=>({d,k:'radar'})).concat({n:'Custom',k:'radar'})},
 {id:'thermo',art:'thermometer',name:'Thermometer',c:'#ffc53d',cost:'Draw 2, keep 1',ask:'I just travelled this far. Am I hotter or colder?',how:'Tap the start, then the end. The map splits halfway and greys out the wrong side.',
  opts:[{d:.5},{d:3},{d:10,s:'ML'},{d:50,s:'L'}].map(o=>({...o,k:'thermo'}))},
 {id:'match',art:'matching',name:'Matching',c:'#2f6bff',cost:'Draw 3, keep 1',ask:'Is your nearest ___ the same as mine?',how:'Tap where you are. The places load for you, then enter the answer.',
  opts:[...PLACES,{n:'Transit line',i:'train',k:'route'},{n:'Station name length',i:'ruler_text',k:'namelen'},div('1st admin. division',5),div('2nd admin. division',8),div('3rd admin. division',10),div('4th admin. division',12),{n:'Landmass',i:'landmass',k:'area'},note('Street or path','street')]},
 {id:'measure',art:'measuring',name:'Measuring',c:'#12a594',cost:'Draw 3, keep 1',ask:'Compared to me, are you closer to or further from ___?',how:'Tap where you are. The places or borders load for you, then enter the answer.',
  opts:[...PLACES,poi('Rail station','train',STATION),line('High-speed rail line','rail','way[railway=rail][highspeed=yes]({b});'),line('International border','border','rel[boundary=administrative][admin_level=2]({b})->.r;way(r.r)({b});'),line('1st admin. border','border','rel[boundary=administrative][admin_level=4]({b})->.r;way(r.r)({b});'),line('2nd admin. border','border','rel[boundary=administrative][admin_level=6]({b})->.r;way(r.r)({b});'),line('Body of water','water','(way[natural=water][name][name!~"[Pp]ool"]({b});rel[natural=water][name]({b});way[waterway=river][name]({b}););'),line('Coastline','coast','way[natural=coastline]({b});'),note('Sea level','sea')]},
 {id:'tent',art:'tentacles',name:'Tentacles',c:'#7c5cff',cost:'Draw 4, keep 2',s:'ML',ask:'Of all the ___ within this distance of me, which are you closest to?',how:'Tap where you are, then pick the hider\'s answer. If they are out of range, the circle goes grey.',
  opts:[...['Museum','Library','Movie theater','Hospital'].map(n=>place(n,{d:1,k:'tent'})),...['Zoo','Aquarium','Amusement park'].map(n=>place(n,{d:15,s:'L',k:'tent'})),{...note('Metro line','train','L'),d:15}]},
 {id:'photo',name:'Photo',c:'#ff9ec4',cost:'Draw 1',ask:'Send us a photo of ___.',how:'Photos don\'t cut the map. Tap one to mark it as asked.',
  opts:[...[['A tree','tree'],['The sky','sky'],['You (selfie)','selfie'],['Widest street','street'],['Tallest structure in your sightline','tower'],['Any building visible from the station','building']].map(o=>note(...o)),
   ...[['Tallest building visible from the station','tower'],['Trace of nearest street or path','street'],['Two buildings','building'],['Restaurant interior','restaurant'],['Train platform','train'],['Park','park'],['Grocery store aisle','cart'],['Place of worship','worship']].map(o=>note(...o,'ML')),
   ...[['Half a mile of streets traced','distance'],['Tallest mountain visible from the station','mountain'],['Biggest body of water in your zone','water'],['Five buildings','building']].map(o=>note(...o,'L'))]}
];
// [name, effect, casting cost, art]; {S|M|L} switches with the game size
const CURSES=[
 ['Bird Guide','You get one chance to film a bird, up to {5|10|15} minutes. Seekers must film one for as long before asking another question.','Film a bird','bird_guide'],
 ['Bridge Troll','Seekers must ask their next question from under a bridge.','Seekers must be at least {1|5|30} miles from you','bridge_troll'],
 ['Cairn','Stack rocks until the tower falls. Seekers must build one with as many rocks before asking another question.','Build a rock tower','cairn'],
 ['Distant Cuisine','Seekers must visit a restaurant serving food from a country at least as far away as the one yours serves, before asking another question.','Be at the restaurant','distant_cuisine'],
 ['Drained Brain','Pick three questions in different categories. Seekers can\'t ask them for the rest of the run.','Discard your hand','drained_brain'],
 ['Egg Partner','Seekers must get an egg before asking another question and protect it. If it cracks before they find you, you gain {30|45|60} minutes. Not playable in the endgame.','Discard 2 cards','egg_partner'],
 ['Endless Tumble','Seekers must roll a die at least 100 ft and land a 5 or 6 before asking another question. If the die hits someone, you gain {10|20|30} minutes.','Roll a die. On a 5 or 6 the curse has no effect','endless_tumble'],
 ['Gambler\'s Feet','For {20|40|60} minutes, seekers roll a die before walking and may only take that many steps before rolling again.','Roll a die. On an even number the curse has no effect','gamblers_feet'],
 ['Hidden Hangman','Seekers must beat you at hangman before asking another question or boarding transit. 5-letter word, 7 wrong letters loses, 10 minutes between tries. After {1|2|3} losses they wait 10 more minutes and it clears.','Discard 2 cards','hidden_hangman'],
 ['Impressionable Consumer','Seekers must enter a place or buy a product they saw advertised before asking another question.','The seekers\' next question is free','impressionable_consumer'],
 ['Jammed Door','For {0.5|1|3} hours, seekers must roll 7 or more on two dice to go through a doorway into a building or vehicle. They can retry a door after {5|10|15} minutes.','Discard 2 cards','jammed_door'],
 ['Labyrinth','Spend up to {10|20|30} minutes drawing a solvable maze. Seekers must solve it before asking another question.','Draw a maze','labyrinth'],
 ['Lemon Phylactery','Each seeker must find a lemon and wear it before asking another question. If one comes off, you gain {30|45|60} minutes. Not playable in the endgame.','Discard a powerup','lemon_phylactery'],
 ['Luxury Car','Send a photo of a car. Seekers must photograph a more expensive one before asking another question.','A photo of a car','luxury_car'],
 ['Mediocre Travel Agent','Send seekers to a public place within {1/4|1/4|1/2} mile of them. They stay {5|5|10} minutes, send 3 photos and bring you a souvenir. If it gets lost, you gain {30|45|60} minutes. They can\'t be on transit when you play it.','The place must be further from you than they are now','mediocre_travel_agent'],
 ['Overflowing Chalice','For the next three questions, draw one extra card. You don\'t keep an extra one.','Discard a card','overflowing_chalice'],
 ['Ransom Note','The seekers\' next question must be made from words and letters cut out of printed material, and be at least 5 words.','Make a ransom note that spells "ransom note"','ransom_note'],
 ['Right Turn','For {20|40|60} minutes, seekers on foot may only turn right at intersections. At a dead end with no right turn for 1,000 ft, they may turn around.','Discard a card','right_turn'],
 ['Spotty Memory','One random question category is disabled at all times. Seekers roll a die for a new one after each question.','Discard a time bonus','spotty_memory'],
 ['Unguided Tourist','Send an unzoomed Street View image from within 500 ft of the seekers, showing a structure. They must find it without the internet before asking a question or using transit.','Seekers must be outside','unguided_tourist'],
 ['Urban Explorer','For the rest of the run, seekers can\'t ask questions on transit or inside stations.','Discard 2 cards','urban_explorer'],
 ['U-Turn','Seekers must get off their current transit at the next station, if other transit serves it within {30|30|60} minutes.','Seekers must be heading the wrong way','u_turn'],
 ['Water Weight','Seekers must get 2 litres of liquid per seeker before asking another question, and carry it for the rest of the run. If it is lost, you gain {30|30|60} minutes.','Seekers must be within 1,000 ft of a body of water','water_weight'],
 ['Zoologist','Photograph a wild fish, bird, mammal, reptile, amphibian or bug. Seekers must photograph one of the same type before asking another question.','A photo of an animal','zoologist']];
const POWERS=[
 ['Veto','Refuse a question. Seekers get no answer and you draw no reward, but it still counts as asked.','veto'],
 ['Randomize','Swap the question for a random unasked one in the same category, and answer that.','randomize'],
 ['Discard 1, Draw 2','Swap one card for two new ones.','discard1'],
 ['Discard 2, Draw 3','Swap two cards for three new ones.','discard2'],
 ['Draw 1, Expand 1','Draw a card and raise your hand limit by one for the rest of the round.','expand'],
 ['Duplicate','Copy any other card in your hand. At the end of the round it can double a time bonus.','duplicate'],
 ['Move','Discard your hand and tell seekers your station. You get {10|20|60} minutes to set up a new hiding zone while they freeze and your timer pauses. Not playable in the endgame.','move']];
const BONUS=[[2,3,5],[4,6,10],[6,9,15],[8,12,20],[12,18,30]];
