import { Communication } from '@nhiko/capability-communication/shard';
import { ShardDom } from '@nhiko/capability-dom/shard';

console.log('[Nhiko:Shard] Content script initialized on:', window.location.href);

const bus = new EventTarget();

const communication = new Communication('shard-communication');
communication.innervate(bus);

const shardDom = new ShardDom('shard-dom');
shardDom.innervate(bus);

