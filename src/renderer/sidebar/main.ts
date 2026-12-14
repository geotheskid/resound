import { mount } from 'svelte'
import '../tokens.css'
import Sidebar from './Sidebar.svelte'

const target = document.getElementById('app')
if (!target) throw new Error('#app is missing from sidebar/index.html')

mount(Sidebar, { target })
