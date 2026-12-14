import { mount } from 'svelte'
import '../tokens.css'
import Curtain from './Curtain.svelte'

const target = document.getElementById('app')
if (!target) throw new Error('#app is missing from curtain/index.html')

mount(Curtain, { target })
