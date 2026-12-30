// Words for "Suggest one" (PA.suggestPassphrase in data-ui.js): simple English, 4 to 8 letters,
// without words that sound like another one, because a passphrase is also said aloud.
// Five random ones out of 2358 give about 55 bits.
(function () {
  'use strict';
  const PA = (window.PA = window.PA || {});
  PA.words = `
able about above absent accent accept acorn across action active actor actual adapt admire adopt adult advice
aerial affair afford afraid after again agent agree ahead airport alarm album alert alien alike alive alley
allow almond almost alone along alpha also always amaze amber among amount ample amuse anchor ancient angle
animal ankle annual answer anthem antler anvil anyone apart apple april apron arcade arch archer arctic area
arena argue arise army aroma around arrange arrive arrow artist ashore aside asleep aspect asset assist atlas
atom attach attend attic august aunt author autumn avenue average avocado avoid awake award aware away awning
axis axle baby bachelor back bacon badge badger bagel baggage bake baker balance balcony ballad ballet balloon
bamboo banana band bandage banjo bank banner banquet barber bargain bark barley barn barrel basil basin basket
batch bath battery beach beacon bead beak beam bean beard beauty beaver become bedroom beef beetle before
begin behind being belief bell belong below belt bench bend benefit beside best better between beyond bicycle
bike bill bind birch bird biscuit bishop bison bite bitter black blade blanket blaze blend bless blink block
bloom blossom blouse blow blue blush boat body boil bold bolt bond bone bonus book boot border borrow boss
bottle bottom bounce boundary bowl bracket braid brain branch brass brave breeze brick bride bridge brief
bright bring brisk broad broccoli bronze brook broom brother brown brush bubble bucket buckle budget buffalo
buffet bugle build bulb bull bundle bunny buoy burger burrow burst bush busy butler butter button buyer buzz
cabbage cabin cabinet cable cactus cage cake calcium calf call calm camel camera camp canal canary candle
candy cane canoe canyon capable cape capital captain caramel caravan carbon card cardinal care career careful
cargo carol carpet carriage carry cart carve case cashew castle casual catch cattle cause caution cave cavern
cedar celery cello cement center central certain chain chair chalk champion chance change channel chapel
chapter charge charm chart chase cheap cheek cheer cheese chef cherry chess chest chestnut chew chicken chief
child chill chimney chin chip chisel choice choose chorus chosen chunk church cider cinema cinnamon circle
circus citizen citrus city civil claim clap clarify class classic claw clay clean clear clerk clever click
cliff climate climb clinic clip cloak clock close closet cloth cloud clover clown club cluster coach coast
coat cobalt cobbler cobra cockpit cocoa coconut code coffee coil coin cold collar collect college colt column
comb combine comedy comet comfort comic common compass complete concert conch condor cone confirm connect
consider control convince cook cookie cool copper copy coral core cork corn corner correct cosmic cost cottage
cotton couch cougar count country couple courage cousin cover cowboy coyote cozy crab cradle craft crane
crater crayon cream create credit crescent crest cricket crisp crocus crop cross crow crowd crown cruise crumb
crunch crush crust crystal cube cuckoo cucumber cupboard cure curious curl curry curtain curve cushion custard
custom cycle cyclist cymbal daily dairy daisy damp dance dark dash date daughter dawn deal debate decade
december decide deck deep defend degree delay delight deliver delta demand denim dentist depart depend depth
deputy desert design dessert detail develop device dial dialect diamond diary dice diesel diet differ digital
dinner dinosaur direct dirt discover dish display distance dive divide dock doctor doll dolphin domain dome
dominoes donate donkey donor door double dough dove down dozen dragon drama drape draw drawer dream dress
drift drill drink drive drop drum duck duet dune during dusk dust duty dwarf dynamic eager eagle early earn
earth easel east easy echo eclipse edge edit educate effort eight elbow elder elect elegant element elephant
elevator eleven else ember embrace emerald emotion empire employ empty enable enamel endless energy engage
engine enjoy enough enter entire entry envelope equal equip eraser escape essay estate evening event ever
every evolve exact example excite exhibit exist exit expand expect expert explain explore export express
extend extra eyebrow fabric face factor factory fade faint fairy faith falcon fall fame family famous fancy
fantasy farm farmer fashion fast father fault fawn feast feather feature february federal feed feel fence fern
ferry fertile festival fetch fiber fiction fiddle field figure file fill film filter final finch find fine
finger finish fire firefly firm first fiscal fish five flag flame flamingo flannel flap flash flask flat flax
fleet flex flight flint flip float flock floor florist flow fluid flute foam focus foil fold folk follow food
foot forage force forecast forest forever forget fork form formal fort fortune forum forward fossil foster
found fountain frame freckle free freight fresh friday fridge friend fringe frog front frost frozen fruit
fudge fuel full funny furnace furrow future gadget gain galaxy gallery gallon gallop game garage garden
garland garlic garment gate gather gauge gazelle gear gecko general genius gentle genuine gesture geyser giant
gift ginger giraffe girl give glacier glad glance glass glaze gleam glide glimpse globe glory glossy glove
glow glue goal goat gold golden golf gondola good goose gopher gorilla gospel gossip gourd govern gown grab
grace grade grain grammar grand granite grant grape graph grass gravity gravy green greet grid griddle grin
grip grocery groove ground group grove grow guard guess guide guitar gulf gull gust habit hail half hall halo
hammer hammock hamster hand handle handy hang happen happy hard harmony harness harp harvest hatch haven hawk
hazel head health heap heart hearth heat heather heavy hedge height helmet help herald herb hermit hero heron
herring hickory hidden high hike hiker hill hinge hint hippo history hobby hockey hold holiday hollow holly
honest honey hood hoof hook hope horizon horn hornet host hotel house hover huddle huge human humble hundred
hungry hunt hurry husband husky hybrid iceberg icicle icon idea ideal identify igloo ignore image imagine
impact import improve inch include income index indigo indoor infant inform inherit initial inlet inner input
inquiry insect inside inspire install intact interest into invent invest invite iris iron island isolate item
itself ivory jacket jaguar january jasmine jazz jeans jelly jersey jewel jigsaw jockey join joke jolly journey
judge juggle juice july jumble jump june jungle junior juniper jury just kangaroo kayak keen keep kennel
kettle kick kidney kind kindle king kingdom kiosk kitchen kite kitten kiwi koala label lace ladder lady
ladybug lagoon lake lamb lamp lance land lantern laptop large lark laser lasso last latch late later laugh
laundry lava lavender lawn lawyer layer lazy leader leaf league lean learn leash least leather leave lecture
ledge left legal legend leisure lemon lemonade lend length lens lentil leopard letter lettuce level lever
liberty library license lichen lift light like lilac lily limb lime limit linen linger link lion liquid list
listen liter little live lively lizard llama load loaf lobby lobster local lock locket locust lodge loft logic
lonely long look loom loop loose lotus loud lounge love loyal luck lucky luggage lullaby lumber lunar lunch
lung luxury lyric machine magazine magenta magic magnet magpie maid major make mallet mallow mammal manage
mandate mango manner manor mansion mantle manual maple marathon marble march margin marigold marina marine
market marmot maroon marsh mascot mask mason mass mast master match material matter mattress maximum maybe
mayor maze meadow meal mean measure mechanic media medium mellow melody melon melt member memory mention
mentor menu mercury merge merit merry mesh message metal meteor method metro middle midnight might migrate
mild mile milk mill mimic mind mineral minimum mint minute miracle mirror miss mist mitten mixture mobile
model modern modest modify module moment monday monkey month moon moose moral more mosaic moss moth mother
motion motor mountain mouse mouth move movie muffin mule multiply museum mushroom music must mutual myself
mystery myth nail name napkin narrow nation nature navy near neat neck nectar need needle neither nephew nerve
nest network neutral never news next nice niece nimble nine noble nobody noise nomad noodle noon normal north
nose notable notch note nothing notice notion novel number nurse nutmeg nylon oasis oath obey object oblong
oboe observe obtain obvious occur ocean october octopus offer office often okay olive olympic omit once onion
online only open opera opinion oppose optic option orange orbit orchard orchid order ordinary organ origin
osprey ostrich other otter outdoor outer outfit outline output outside oval oven over owner oxygen oyster
ozone pace pack package paddle paddock page pail paint palace palette palm pancake panda panel panther papaya
paper parade parcel parent park parka parrot parsley part partner party pass passage passion past pasta paste
pastel pastry pasture patch path patient patio patrol pattern pave pavement payment peach peacock peak peanut
pearl pebble pecan peel pelican pencil penguin penny people pepper perch perfect perfume perhaps period permit
person petal phone photo phrase physics piano pick pickle picnic picture pier pigment pillar pillow pilot
pinch pine pink pint pioneer pipe pirate pitch pizza place plan planet plank plant plaster plastic plate
plateau platform play player plaza please pleat plenty plot pluck plug plum plumber plural plush pocket podium
poem poet point polar police polite pollen polo pond pony pool popcorn poplar poppy popular porch porridge
port portion portrait position possible post poster potato potter pottery pouch pound powder power practice
prairie praise predict prefer prepare present press pretty pretzel prevent price pride primary prince print
prism private prize problem process produce program project promise proof proper propose protect proud provide
public pudding puddle puffin pull pulley pulp pulse puma pump pumpkin punch pupil puppet puppy purchase pure
purple purpose purse push puzzle pyramid quail quality quantum quarry quarter quartz queen query quest
question quick quiet quill quilt quince quit quiz quota quote rabbit raccoon race racket radar radio radish
raft rail railway rainbow raise raisin rally ramp ranch random range ranger rapid rare rascal rather raven
ravine reach react read ready real reason rebuild recall receive recipe record recycle reed reef reflect
reform refresh region regular reindeer rejoice relax relay release relief rely remain remedy remember remind
remote remove render renew rent repair repeat reply report rescue resemble reserve resin resist resource
respond rest result retire retreat return reunion reveal review reward ribbon rice rich ride ridge rigid rinse
ripple rise ritual river roast robe robin robot robust rock rocket rodeo romance roof rookie room rooster rope
rose rosemary rotate rough round routine rover royal rubber ruby rudder rugby ruler runner runway rural rush
rustic saddle safari safe saffron sage sailor salad salmon salon salt salute same sample sand sandal sandwich
satchel satin satisfy saturn saucer sausage save savory scale scallop scan scarf scatter scene scenic school
science scissors scone scoop scooter score scout scrap screen screw script scroll scrub sculptor seal search
season seat second secret section security seed seek segment select sell senator send senior sense sentence
sequel series serious serve service sesame session settle setup seven shade shadow shake shallow shampoo shape
share shark sharp shawl shed sheep sheet shelf shell shelter sheriff shield shift shine ship shirt shoe shop
shore short shorts should shoulder shout shovel show shower shrimp shrub shrug shuffle shutter shuttle sibling
side sign signal silence silent silk silly silver similar simple since sing singer siren sister sitcom size
skate sketch skill skin skirt skunk skylark slab slate sled sleep sleet sleeve slender slice slide slight slim
slipper slope slot slow small smart smile smooth snack snail snap sneeze snow snowman soap soccer social sock
soda sofa soft soil solar soldier solid solo solution solve someone song soon sorry sort sound soup south
space spare spark sparrow spatula speak special speech speed spell spend sphere spice spider spike spinach
spiral spirit splash split sponge spoon sport spot spray spread spring sprout spruce square squash squeeze
squid squirrel stable stack stadium staff stage stamp stand staple star start state station statue stay steady
steam steep stem step stereo stew stick still stingray stir stirrup stitch stock stomach stone stool store
storm story stove strait strategy straw stream street stretch stride string strip stripe strong student studio
study stuff stumble sturdy style subject submit subway success such sudden suffix sugar suggest suit suitcase
sultan summer summit sunday sunny sunrise sunset super supper supply support supreme sure surf surface surgeon
surplus surprise surround survey swallow swamp swan swap sweater swift swim swing switch symbol symptom syrup
system table tablet tackle tadpole tailor talent talk tall tame tangent tangle tango tank tape target tart
task taste taxi teach teacher team teapot tease teaspoon temper temple tenant tender tennis tent term terrace
test text texture thank theme theory thermal thick thimble thing think third thirsty thirty this thistle thorn
thought thread three thrive throat throne throw thumb thunder ticket tidy tiger tight tile timber timid tiny
tissue title toast toaster today toddler toffee together toilet token tomato tomorrow tone tongue tonight tool
tooth topaz topic torch tornado tortoise toss total toucan touch tour tourist toward towel tower town track
tractor trade traffic trail train transfer trapeze travel tray treasure treat tree trellis trend trial
triangle tribe trick trigger trim trip trolley trophy tropic trouble trousers trout truck true trumpet trunk
trust truth tuba tube tuesday tugboat tulip tumble tuna tundra tunnel turban turbine turkey turnip turtle
tuxedo twelve twenty twice twig twilight twin twist type typical umbrella unable uncle uncover under unfold
unicorn uniform union unique unit universe unlock until unusual unveil update upgrade uphold upon upper
upright uptown urban urgent useful user usual utensil utility vacant vacuum vague valid valley valve vanilla
vanish vapor various vase vast vault vehicle velvet vendor venture verb verify verse version very vessel
veteran viable vibrant victory video view village vine vineyard vintage vinyl viola violet violin virtual visa
visit visual vital vivid vocal voice volcano volume vote voyage vulture waffle wage wagon waiter walk wall
wallet walnut waltz wander want warbler warm warrior wash wasp water wealth weasel weave wedding weekend weigh
welcome welder well west what wheat wheel when whiff while whip whisker whisper whistle white wide width wild
willow wind window wing wink winner winter wire wisdom wise wish witness wizard wolf woman wonder woodland
wool word work workshop world worth yacht yard yarn year yeast yellow yodel yogurt young youth zebra zenith
zero zigzag zinc zipper zodiac zone zoom
`.trim().split(/\s+/);
})();
