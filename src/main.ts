import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { requestPersistentStorage } from './lib/data/db'

// Ask the phone to keep our data even when storage runs low.
void requestPersistentStorage()

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
