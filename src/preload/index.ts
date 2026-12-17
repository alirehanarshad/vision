import { contextBridge } from 'electron';
import { companionPreloadApi } from './api';

contextBridge.exposeInMainWorld('companionApi', companionPreloadApi);
