import type { App } from 'vue';
import Antd from 'ant-design-vue';
import { Button } from './Button';
import VXETable from 'vxe-table';
import VXEUI from 'vxe-pc-ui';

export function registerGlobComp(app: App) {
  // 迁移改造：全局注册整个 Ant Design Vue，使搬迁页面的 <a-table>/<a-card>/<a-form> 等标签可用。
  // Vben 默认仅注册 Input/Button/Layout（按需局部引入），而我们的业务页用的是全局标签写法。
  // Vben 的 Button 需在 Antd 之后注册以覆盖同名 AButton（开发环境会提示一次「已注册」，属预期）。
  app.use(Antd).use(Button).use(VXETable).use(VXEUI);
}
