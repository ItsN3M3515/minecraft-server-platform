// How each kind of person and monster on two legs looks.
import { makePerson } from './person.js';

// Some keys are historical: shade is the enderman, tusker the piglin, guardian the iron golem and bandit the
// pillager; smith, baker, weaver and farmer are villagers.
export const PEOPLE_KINDS = {
  builder: makePerson({
    skin: '#e0a98a', hair: '#7a4a22', shirt: '#2f8fd1', pants: '#27457a', hat: 'cap', hatColour: '#e6a12e',
  }),
  miner: makePerson({
    skin: '#c98d68', hair: '#2b1f14', shirt: '#7a6a55', pants: '#3a3a44', hat: 'helm',
  }),
  fisherman: makePerson({
    skin: '#bd8a6b', brow: '#503524', nose: '#aa765d', shirt: '#876646', pants: '#695038', hat: 'straw',
    belt: '#41382d', mouth: false, torsoWidth: 6,
  }),
  trader: makePerson({
    skin: '#bd8a6b', nose: '#aa765d', brow: '#503524', shirt: '#345397', pants: '#253861', hat: 'hood',
    hatColour: '#324f91', scarf: '#bd4936', belt: '#dfad4c', torsoWidth: 6, mouth: false,
  }),
  farmer: makePerson({
    skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#8a6336', pants: '#8a6336', hat: 'straw',
    belt: '#4a3519', mouth: false,
  }),
  smith: makePerson({
    skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#3a3a44', pants: '#3a3a44', belt: '#2a2a2a',
    mouth: false,
  }),
  baker: makePerson({
    skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#efe6d0', pants: '#efe6d0', belt: '#b23a2c',
    mouth: false,
  }),
  weaver: makePerson({
    skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#7d4bb5', pants: '#7d4bb5', belt: '#e6c95a',
    mouth: false,
  }),
  guardian: makePerson({
    skin: '#d6d3ca', shirt: '#c4c0b6', pants: '#aeaa9f', sleeve: '#d6d3ca', hand: '#bdb9af', boots: '#8f8b80',
    moss: '#4f8a2c', eye: '#7a1f12', brow: '#8f8b80', nose: '#bdb9af', mouth: false, torsoWidth: 13,
    armWidth: 6, armLength: 18, legWidth: 6, scale: 1.5,
  }),
  bandit: makePerson({
    skin: '#a3a296', shirt: '#4a4453', pants: '#2f2b38', eye: '#2a2a2a', brow: '#2a2a2a', nose: '#8f8e82',
    mouth: false, belt: '#6b4f2a',
  }),
  zombie: makePerson({
    skin: '#6f9a63', hair: '#3f5f3a', shirt: '#3f6f8a', pants: '#2f3a55', eye: '#20180f', mouth: false,
    belt: '#2a2a2a',
  }),
  skeleton: makePerson({
    skin: '#d9d7cc', shirt: '#c9c6b8', pants: '#b6b3a4', sleeve: '#d9d7cc', hand: '#c9c6b8', boots: '#a09d8e',
    eye: '#1a1a1a', mouth: false, belt: '#8a8778',
  }),
  frost: makePerson({
    skin: '#c7dfea', shirt: '#9cc4d8', pants: '#8ab0c4', sleeve: '#c7dfea', hand: '#b6d4e2', boots: '#7a9cb0',
    eye: '#2a4a6a', mouth: false, hair: '#e8f6fc',
  }),
  // Endermen never wear the storm and full-moon armour; their power is the teleport.
  shade: { ...makePerson({
    skin: '#16121e', shirt: '#1d1828', pants: '#16121e', sleeve: '#16121e', hand: '#16121e', boots: '#0e0b14',
    eye: '#d946ef', mouth: false, torsoWidth: 3, armWidth: 3, armLength: 20, legWidth: 3, scale: 1.55,
  }), neverArmoured: true },
  tusker: makePerson({
    skin: '#e0a090', snout: '#efb9a6', shirt: '#7a4a28', pants: '#4a2c1a', eye: '#2a1a10', mouth: false,
    belt: '#c9a227', scale: 1.1,
  }),
  knight: makePerson({
    skin: '#e0a98a', hair: '#7a4a22', shirt: '#9aa6ad', pants: '#7b8790', sleeve: '#b4bfc6', boots: '#5e6a73',
    hat: 'helm', belt: '#c9a227',
  }),
  paladin: makePerson({
    skin: '#c98d68', hair: '#2b1f14', shirt: '#d9b945', pants: '#a88a2a', sleeve: '#e6c95a', boots: '#7a6420',
    hat: 'helm', hatColour: '#dfbc48', belt: '#2f6fb2',
  }),
  voyager: makePerson({
    skin: '#f0c3a4', hair: '#7d2f7d', shirt: '#4ad0d8', pants: '#2e8c93', sleeve: '#6fe0e6', boots: '#1f6168',
    hat: 'helm', hatColour: '#64ccc8', belt: '#efe6d0',
  }),
  ranger: makePerson({
    skin: '#d8a07f', hair: '#3f2d18', shirt: '#3f7a3a', pants: '#4a3a24', hat: 'hood', hatColour: '#2f5f2c',
    scarf: '#2f5f2c', belt: '#6b4f2a',
  }),
  scout: makePerson({
    skin: '#a87452', hair: '#191919', shirt: '#8a4a2a', pants: '#3a3a44', hat: 'cap', hatColour: '#2f5f2c',
    belt: '#2a1c0e',
  }),
  homesteader: makePerson({
    skin: '#f0c3a4', hair: '#b5502f', shirt: '#b84a3a', pants: '#3f6f8a', hat: 'straw', belt: '#6b4f2a',
  }),
  seeker: makePerson({
    skin: '#c9926f', hair: '#d7d7d7', shirt: '#2f6f6a', pants: '#2a3a44', hat: 'hood', hatColour: '#1f4f4a',
    scarf: '#a7f3d0', belt: '#c9a227',
  }),
  runner: makePerson({
    skin: '#e0a98a', hair: '#e6a12e', shirt: '#f2d44b', pants: '#3a3a55', hat: 'cap', hatColour: '#e0392d',
  }),
  speed: makePerson({
    skin: '#d8a07f', hair: '#191919', shirt: '#ff5ab0', pants: '#2a2a3a', hat: 'cap', hatColour: '#5decf5',
    belt: '#5decf5',
  }),
};
