import { mount } from 'svelte'
import '../tokens.css'
import Palette from './Palette.svelte'

const target = document.getElementById('app')
if (!target) throw new Error('#app is missing from palette/index.html')

mount(Palette, { target })
