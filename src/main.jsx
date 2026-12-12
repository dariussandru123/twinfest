import React from 'react'
import {createRoot} from 'react-dom/client'
import {App} from './festival/App'
import './festival/style.css'
import './festival/views.css'
import './festival/shell.css'
import './festival/program.css'

createRoot(document.getElementById('root')).render(<App/>)
