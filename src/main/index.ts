import { app } from 'electron';
import { AppController } from '@main/app-controller';
import { registerIpc } from '@main/ipc';

app.setName('OnTask');
app.setAppUserModelId('com.andykr1k.ontask');

const controller = new AppController();

app.whenReady().then(async () => {
  registerIpc(controller);
  await controller.init();
});

app.on('window-all-closed', () => {
  // Keep the tray app running when its auxiliary windows close.
});

app.on('before-quit', async () => {
  await controller.shutdown();
});
