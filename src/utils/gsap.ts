import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'

gsap.registerPlugin(CustomEase)
CustomEase.create('readyBounce', '0.16,1.45,0.34,1')
CustomEase.create('cardBounce', '0.18,1.4,0.35,1')
