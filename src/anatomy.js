import {builder,paint} from './form.js'
import {skull} from './skull.js'
import {thorax} from './thorax.js'
import {limbBones} from './limb-bones.js'
import {pelvis,spine} from './axial.js'

export function anatomy(root,female=false){
  // All surface variation is geometry and matt, untextured material.
  const mat={
    bone:paint(0xeee7da,.81),ridge:paint(0xf8f2e6,.74),
    joint:paint(0xd8d0c0,.75),cartilage:paint(0xbfb8ae,.86),
    enamel:paint(0xfff9ec,.5),recess:paint(0x64574e,.94)
  }
  const make=builder(root,mat)
  const hip=pelvis(make,female),torso=thorax(make,female),head=skull(make,female)
  const {waist,collar,articulate}=spine(make,hip,torso,head)
  const limbs=[5,9,13,17].map(i=>limbBones(make,i))
  // Preserve joint centres, segment lengths and the height of the soles.
  if(female)for(const {top,lower,end,leg} of limbs){
    const width=leg?.94:.92
    for(const segment of [top,lower])segment.scale.set(width,1,width)
    end.scale.set(.94,1,.94)
  }
  return {hip,torso,head,waist,collar,limbs,mat,articulate}
}
