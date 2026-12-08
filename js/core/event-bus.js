/* 游戏内事件总线。订阅返回清理函数，供对局级模块退出时使用。 */
(function () {
  'use strict';
  var NS = window.NS = window.NS || {};
  var events = new Map(), observers = new Set();

  function off(event, listener) {
    var listeners = events.get(event);
    if (!listeners) return;
    listeners.delete(listener);
    if (listeners.size === 0) events.delete(event);
  }

  function subscribe(event, listener, once) {
    if (!events.has(event)) events.set(event, new Map());
    var listeners = events.get(event);
    if (!listeners.has(listener)) listeners.set(listener, { once: once });
    var entry = listeners.get(listener);
    return function () {
      if (events.get(event) === listeners && listeners.get(listener) === entry) off(event, listener);
    };
  }

  NS.bus = {
    on: function (event, listener) { return subscribe(event, listener, false); },
    once: function (event, listener) { return subscribe(event, listener, true); },
    off: off,
    observe: function (listener) {
      observers.add(listener);
      return function () { observers.delete(listener); };
    },
    emit: function (event, payload) {
      var listeners = events.get(event);
      if (listeners) Array.from(listeners).forEach(function (pair) {
        if (events.get(event) !== listeners || listeners.get(pair[0]) !== pair[1]) return;
        if (pair[1].once) off(event, pair[0]);
        pair[0](payload);
      });
      Array.from(observers).forEach(function (listener) {
        if (observers.has(listener)) listener(event, payload);
      });
    },
    clear: function () { events.clear(); observers.clear(); }
  };
})();
