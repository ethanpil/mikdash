// the Shabbat cut. date: F = Friday 26 Marcheshvan, S = Shabbat 27 Marcheshvan
import {nashim,yisrael} from '../crowds.mjs';
const F='2026-11-06', S='2026-11-07';
export default [
 // Friday
 {id:'p01',date:F,t:'sunrise+186',len:6.4,ev:0.75,cam:[[0,60,-330,120],[1,170,-20,70]],look:[[0,200,330,20],[1,212,330,30]],fov:46,vo:[['m01',0.5]],title:'Jerusalem'},
 {id:'p02',date:F,t:'sunrise+214.42',len:3,ev:1.1,cam:[[0,216,391.9,18.2],[1,216.3,392.2,18.4]],look:[[0,219.3,394.2,17.7]],fov:46,vo:[['m02',0]],title:'Baking the Showbread'},
 {id:'p03',date:F,t:'sunset-110',len:2.4,ev:1.3,cam:[[0,236.6,328.6,16.8],[1,236.4,329.4,17]],look:[[0,232.9,334,18.8]],fov:48,vo:[['m03',0.1]],title:'The Altar Is Wiped Clean'},
 {id:'p05',date:F,t:'sunset-73.812',len:2.6,ev:0.8,cam:[[0,230.6,314.6,25.9],[1,230,314.3,26.1]],look:[[0,226.8,320.6,27.6]],fov:48,title:'The Last of the Week'},
 {id:'p06',date:F,t:'sunset-39.52',len:4.8,ev:0.85,cam:[[0,224.2,257,39.4],[1,224.6,256.3,39.9]],look:[[0,221.3,262,39.7]],fov:46,vo:[['m04',0.5]],title:'Three Blasts: Stop Your Work'},
 {id:'p07',date:F,t:'sunset-34',len:3.6,speed:480,ev:0.85,cam:[[0,470,250,84],[1,440,270,78]],look:[[0,200,330,34]],fov:46,title:'The Sun Sinks'},
 {id:'p08',date:F,t:'sunset-3.52',len:4,ev:0.95,cam:[[0,226.6,259.6,39.2],[1,227,259.2,39.4]],look:[[0,220.8,262,39.6]],fov:46,vo:[['m05',0.5]],title:'Three More: Shabbat'},
 {id:'p09',date:F,t:'sunset+6',len:5.4,cam:[[0,230,340,27],[1,262,331,46]],look:[[0,220,321,29],[1,200,330,38]],fov:52},
 // the night of Shabbat
 {id:'q01',date:F,t:'tzeit+80',len:5.4,cam:[[0,246,349,42],[1,234,338,32]],look:[[0,220,322,26]],fov:50,vo:[['m06',0.2]],title:'No One Feeds the Fire'},
 {id:'q02',date:F,t:'tzeit+90',len:4.6,ev:0.95,cam:[[0,127.2,328.5,23],[1,129.4,327.6,23.4]],look:[[0,130.4,323.2,25.2]],fov:46,vo:[['m07',1]],title:'The Lights of Shabbat'},
 {id:'q03',date:S,t:'alot-62.82',len:2.6,ev:1.2,cam:[[0,211.6,406,16.4]],look:[[0,210.8,403.4,17]],fov:50,vo:[['m08',0.1]],title:'The Keys Under the Stone'},
 {id:'q04',date:S,t:'alot-55.68',len:4.2,ev:1.3,cam:[[0,234.2,319.2,18],[1,234.3,319.9,18.2]],look:[[0,240,319.4,18.5]],fov:80,title:'The Rounds, Without Fire'},
 {id:'q05',date:S,t:'alot-44.80',len:2.8,ev:1.1,cam:[[0,227.6,314.4,25.8],[1,227.9,314.9,25.9]],look:[[0,224,317,26.7]],fov:48,vo:[['m09',0.1]],title:'Lifting the Ashes'},
 {id:'q06',date:S,t:'alot-38.84',len:2.6,ev:1.25,cam:[[0,214,267.4,17]],look:[[0,227,273.4,18.4]],fov:46},
 {id:'q07',date:S,t:'alot-15.24',len:3.4,cam:[[0,231.6,317.6,25.9],[1,231.3,317.2,26.1]],look:[[0,227.8,322.6,27.8]],fov:50,vo:[['m10',0.1]],title:'Two Logs for the Morning'},
 // the morning
 {id:'r01',date:S,t:'sunrise-6.4',len:3.6,speed:3,ev:1,cam:[[0,267,330.5,10.6],[1,265.4,330.5,12]],look:[[0,256,330.5,18.6]],fov:56,vo:[['m11',0.6]],title:'The Gates Open'},
 {id:'r02',date:S,t:'sunrise-3.6',len:5,speed:6,ev:0.9,cam:[[0,134.4,330.5,23.3],[1,142,330.5,24.2]],look:[[0,160,330.5,29]],fov:56,vo:[['m12',0.7]],title:'The Great Doors'},
 {id:'r04',date:S,t:'sunrise+40.4',len:5.4,ev:1,cam:[[0,80.5,373.4,23],[1,79,374.4,22]],look:[[0,77.4,383.4,18]],fov:50,vo:[['m13',0.1]],title:'Blessing of the Outgoing Watch'},
 {id:'r05',date:S,t:'sunrise+64.27',len:4,ev:0.8,cam:[[0,127.6,332.4,24],[1,128,331.9,24.1]],look:[[0,133.4,330.4,25.2]],fov:46,vo:[['m14',1.8]],title:'The Incense'},
 {id:'r06',date:S,t:'sunrise+71.6',len:5,ev:0.8,cam:[[0,184.2,331.8,23.2],[1,185.4,333.2,23]],look:[[0,181.3,331,25.4]],fov:50,vo:[['m15',0.2]],title:'The High Priest Blesses'},
 {id:'r07',date:S,t:'sunrise+78.455',len:3,speed:1.6,ev:0.8,cam:[[0,226.4,305.4,25.6],[1,226.8,306,25.7]],look:[[0,220.6,309.6,27.4]],fov:46,title:'In Garments of Gold'},
 {id:'r08',date:S,t:'sunrise+90.54',len:3.6,ev:0.8,cam:[[0,202.6,304.6,26.4],[1,203.2,304.2,26.6]],look:[[0,206,309.4,27.2]],fov:46,vo:[['m16',0]],title:'The Wine'},
 {id:'r09',date:S,t:'sunrise+90.585',len:2.6,ev:0.85,cam:[[0,240,334.6,15.4],[1,239.6,333.4,15.6]],look:[[0,243.8,329.8,17.6]],fov:46,title:'A Song for the Sabbath Day'},
 {id:'r10',date:S,t:'sunrise+91',len:3.8,ev:0.85,cam:[[0,241.6,341,16.6],[1,241.6,322,16.6]],look:[[0,243.9,337.6,17.4],[1,243.9,318.6,17.4]],fov:48,vo:[['m17',0.5]]},
 {id:'r11',date:S,t:'sunrise+95.38',len:4.6,ev:0.8,hide:[[262,255,420,400]],extras:nashim(0.5,44,14,272,378),cam:[[0,392,331,40],[1,376,331,46]],look:[[0,290,330.5,6],[1,280,330.5,8]],fov:52,vo:[['m18',0.5]],title:'The People Bow'},
 // musaf
 {id:'s01',date:S,t:'sunrise+103.59',len:3.2,ev:0.85,cam:[[0,167.4,393.6,17.3],[1,167,392.8,17.6]],look:[[0,161.6,399.4,17.4]],fov:52,vo:[['m19',0.1]],title:'Musaf: Two Lambs More'},
 {id:'s02',date:S,t:'sunrise+109.325',len:2.6,speed:1.0,ev:1,cam:[[0,237.8,333.6,16.8],[1,237.4,334,17]],look:[[0,233.6,338.4,18.8]],fov:46},
 {id:'s03',date:S,t:'sunrise+122.5',len:2.8,ev:0.8,speed:1.3,cam:[[0,216.4,291.6,22.2],[1,216.6,293.4,22.8]],look:[[0,221.4,281.5,19.2]],fov:50,title:'Up the Ramp'},
 {id:'s04',date:S,t:'sunrise+134.206',len:2.6,ev:0.75,cam:[[0,225.6,315.4,25.8],[1,225,315,26]],look:[[0,228.8,320.2,27.6]],fov:50},
 {id:'s05',date:S,t:'sunrise+140.6',len:3,ev:0.85,cam:[[0,239.4,328,15.5],[1,239.8,328.6,15.6]],look:[[0,243.8,331,17.6]],fov:46,vo:[['m20',0.4]],title:'Ha’azinu, the Song of Moses'},
 {id:'s06',date:S,t:'sunrise+141.3',len:4.2,ev:0.85,cam:[[0,236,300,23],[1,240,322,17]],look:[[0,244,326,16.6],[1,244,335,17.4]],fov:50},
 {id:'s07',date:S,t:'sunrise+144.88',len:2.8,ev:0.85,cam:[[0,239.4,334.6,15.4],[1,239.8,335,15.5]],look:[[0,243.6,331,17.8]],fov:46,title:'Nine Blasts for Musaf'},
 // the bread
 {id:'t01',date:S,t:'sunrise+149.27',len:3,ev:0.9,cam:[[0,135.8,335.6,22.7],[1,135,335.8,22.9]],look:[[0,146,335.2,25]],fov:52,vo:[['m21',0]],title:'The Showbread'},
 {id:'t02',date:S,t:'sunrise+150.6',len:2.6,ev:0.9,cam:[[0,133.9,335,24.4],[1,133.6,335,24.6]],look:[[0,130.2,337.4,25.6]],fov:50},
 {id:'t03',date:S,t:'sunrise+150.75',len:6,speed:2,ev:0.9,cam:[[0,127,336.2,33],[1,133.4,336.2,32]],look:[[0,130.3,337.5,24]],fov:50,vo:[['m22',0.1]],title:'Never an Empty Table'},
 {id:'t04',date:S,t:'sunrise+157.47',len:4.9,ev:0.9,speed:0.8,cam:[[0,167,319.8,23],[1,166.6,320.2,23.2]],look:[[0,164.2,323.2,24.6]],fov:44,vo:[['m23',0.1]],title:'Still Warm'},
 {id:'t05',date:S,t:'sunrise+161.76',len:3.4,ev:0.8,cam:[[0,205.8,308.6,25.6],[1,206.2,308.8,25.8]],look:[[0,206.4,313.2,27]],fov:46,vo:[['m24',0.1]],title:'Frankincense on the Fire'},
 {id:'t06',date:S,t:'sunrise+168.7',len:4.6,ev:0.8,cam:[[0,247,328,27],[1,242.6,335.6,19]],look:[[0,237.5,328,16],[1,239.6,329,18.6]],fov:68,title:'Six for Us, Six for You'},
 // the long afternoon
 {id:'u01',date:S,t:'d4.98',len:3.5,ev:0.85,cam:[[0,29.6,388,9.6],[1,30.4,386.5,10.4]],look:[[0,37.4,380,11.4]],fov:52,vo:[['m25',0]],title:'The Court Among the People'},
 {id:'u02',date:S,t:'d6.2',len:3.6,speed:1750,ev:0.75,cam:[[0,300,470,70],[1,340,440,64]],look:[[0,212,330,28]],fov:46,title:'The Day Turns'},
 {id:'u03',date:S,t:'sunset-207.5',len:2.8,ev:1,cam:[[0,79.4,381.4,27],[1,80.6,380.2,25]],look:[[0,80,380,16]],fov:56,vo:[['m26',0.2]],title:'The New Watch Casts Lots'},
 {id:'u05',date:S,t:'sunset-144.05',len:3.6,ev:0.9,cam:[[0,126.8,322.4,24.4],[1,127.3,321.9,24.8]],look:[[0,130.4,324,25.8]],fov:46,vo:[['m27',0.2]],title:'Lighting the Menorah'},
 {id:'u04',date:S,t:'sunset-133.052',len:2.6,ev:0.95,cam:[[0,225.6,312.8,25.8],[1,226,313.2,25.9]],look:[[0,221.6,317,27.4]],fov:50,title:'The Afternoon Offering'},
 {id:'u06',date:S,t:'sunset-124.67',len:4.8,ev:1.2,cam:[[0,239.6,326,15.4],[1,239,331,15.2]],look:[[0,244,331,17.8]],fov:52,vo:[['m28',0.2]],title:'The Song at the Sea'},
 // the going out
 {id:'v01',date:S,t:'tzeit-15.1',len:4.2,speed:6,ev:1.1,cam:[[0,140,330.5,24.6],[1,132,330.5,24]],look:[[0,162,330.5,29]],fov:52,vo:[['m29',0.6]],title:'The Doors Close'},
 {id:'v02',date:S,t:'tzeit+58',len:3.2,cam:[[0,232,314.8,25.9],[1,231.6,314.2,26.1]],look:[[0,226.4,320.6,27.8]],fov:50,vo:[['m30',0.2]],title:'The Forks Return to the Fire'},
 {id:'v03',date:S,t:'tzeit+150',len:8.8,ev:1.8,ease:'io',cam:[[0,238,330.5,42],[1,262,330.5,230]],look:[[0,215,330.5,22],[1,226,330.5,14]],fov:46,vo:[['m31',1.6]]},
];
