M=https://maps.mail.ru/osm/tools/overpass/api/interpreter
q(){ [ -s $1.json ] && return; for i in 1 2 3 4 5; do curl -sS -m 90 -A "Mozilla/5.0 Chrome/143" -o $1.tmp -w "%{http_code}" --data-urlencode "data=[out:json][timeout:80];$2" $M > $1.log 2>&1; if grep -q '^200' $1.log && python3 -I -c "import json,sys;j=json.load(open('$1.tmp'));sys.exit('remark' in j)" 2>/dev/null; then mv $1.tmp $1.json; echo "$1 $(wc -c <$1.json)"; return; fi; sleep 3; done; echo "$1 failed $(cat $1.log)"; }
B=37.20,-122.62,38.10,-121.72
case $1 in
1) q poi "(nwr[aeroway=aerodrome][iata]($B);node[natural=peak][name]($B);nwr[leisure=park][name]($B);nwr[tourism~\"^(theme_park|zoo|aquarium|museum)\$\"]($B);nwr[leisure=golf_course]($B);nwr[amenity~\"^(cinema|hospital|library)\$\"]($B);nwr[office=diplomatic][diplomatic=consulate]($B);nwr[railway~\"^(station|halt)\$\"]($B););out center tags;"
   q coast "way[natural=coastline]($B);out geom($B);";;
2) q routes "rel[type=route][route~\"^(subway|light_rail|train|tram|monorail|ferry|bus)\$\"]($B);out body;"
   q stops "rel[type=route][route~\"^(subway|light_rail|train|tram|monorail|ferry|bus)\$\"]($B);node(r)($B);out;";;
3) q adm "rel[boundary=administrative][admin_level~\"^(4|6|8|10)\$\"]($B);out tags;"
   q bord "rel[boundary=administrative][admin_level=6]($B)->.r;way(r.r)($B);out geom($B);"
   q water "(way[natural=water][name][name!~\"[Pp]ool\"]($B);rel[natural=water][name]($B);way[waterway=river][name]($B););out geom($B);"
   q hsr "way[railway=rail][highspeed=yes]($B);out geom($B);"
   q places "node[place~\"^(city|town|village|suburb|neighbourhood|quarter|hamlet)\$\"][name]($B);out;"
   q b4 "rel[boundary=administrative][admin_level=4]($B)->.r;way(r.r)($B);out geom($B);";;
esac
