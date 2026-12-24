import { alfaGiulietta } from './alfa-giulietta';
import { audiQuattro } from './audi-quattro';
import { bmwM3 } from './bmw-m3';
import { bydFlyer } from './byd-flyer';
import { citroenVisa } from './citroen-visa';
import { cupraIbiza } from './cupra-ibiza';
import { dacia1300 } from './dacia-1300';
import { fordRs200 } from './ford-rs200';
import { hondaCivic } from './honda-civic';
import { hyundaiPony } from './hyundai-pony';
import { lanciaDelta } from './lancia-delta';
import { mazda3 } from './mazda-3';
import { mercedes190e } from './mercedes-190e';
import { mgMetro, wuling } from './mg-wuling';
import { nissanZ } from './nissan-z';
import { mitsubishiLancer } from './mitsubishi-lancer';
import { peugeot205 } from './peugeot-205';
import { alpineA290, renault5 } from './renault-alpine';
import { subaruImpreza } from './subaru-impreza';
import { toyotaCelica } from './toyota-celica';
import { lynkCo, polestar, volvo480 } from './volvo-480';
import { vwGolf } from './vw-golf';
import type { CarNode } from '../lib/carBuilder';

/** The game's own car models, by the id in data/cars.json. */
export const CARS: Record<string, () => CarNode> = {
  'lancia-delta': lanciaDelta,
  'renault-5': renault5,
  'alpine-a290': alpineA290,
  'audi-quattro': audiQuattro,
  'ford-rs200': fordRs200,
  'toyota-celica': toyotaCelica,
  'subaru-impreza': subaruImpreza,
  'mg-metro': mgMetro,
  wuling,
  'peugeot-205': peugeot205,
  'hyundai-pony': hyundaiPony,
  'citroen-visa': citroenVisa,
  'dacia-1300': dacia1300,
  'cupra-ibiza': cupraIbiza,
  'bmw-m3': bmwM3,
  'vw-golf': vwGolf,
  'honda-civic': hondaCivic,
  'lynk-co': lynkCo,
  'volvo-480': volvo480,
  polestar,
  'nissan-z': nissanZ,
  'mitsubishi-lancer': mitsubishiLancer,
  'mazda-3': mazda3,
  'mercedes-190e': mercedes190e,
  'alfa-giulietta': alfaGiulietta,
  'byd-flyer': bydFlyer,
};
