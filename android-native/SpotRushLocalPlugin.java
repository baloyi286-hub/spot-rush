package com.spotrush.tv;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;

@CapacitorPlugin(name = "SpotRushLocal")
public class SpotRushLocalPlugin extends Plugin {
    private static SpotRushServer server;
    @PluginMethod
    public void start(PluginCall call) {
        try {
            if (server == null) server = new SpotRushServer(getContext().getApplicationContext());
            String ip = SpotRushServer.localIp();
            if (ip == null) { call.reject("Connect the TV to Wi-Fi to enable phone controllers."); return; }
            JSObject response = new JSObject();
            response.put("ip", ip);
            response.put("port", server.port());
            response.put("wsPort", server.websocketPort());
            response.put("url", "http://" + ip + ":" + server.port());
            call.resolve(response);
        } catch (Exception e) { call.reject("Unable to start TV server: " + e.getMessage()); }
    }
}
