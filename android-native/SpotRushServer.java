package com.spotrush.tv;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.Log;
import fi.iki.elonen.NanoHTTPD;
import fi.iki.elonen.NanoWSD;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.concurrent.CopyOnWriteArrayList;

public class SpotRushServer extends NanoWSD {
    private final AssetManager assets;
    private final CopyOnWriteArrayList<PlayerSocket> sockets = new CopyOnWriteArrayList<>();
    private PlayerSocket tv;
    private final PlayerSocket[] players = new PlayerSocket[2];
    private final String[] names = new String[2];
    private final int[] fills = new int[2];
    private final int[] scores = new int[2];
    private final long[] lastFill = new long[2];
    private String code = "";
    private String phase = "lobby";
    private int turn = 0, cursor = 0, boardSize = 80, target = 0, winner = -1;

    public SpotRushServer(Context context) throws java.io.IOException {
        super(8765);
        assets = context.getAssets();
        start(NanoHTTPD.SOCKET_READ_TIMEOUT, false);
    }

    public static String localIp() {
        try {
            for (NetworkInterface iface : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!iface.isUp() || iface.isLoopback()) continue;
                for (java.net.InetAddress a : Collections.list(iface.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    @Override public Response serveHttp(IHTTPSession session) {
        String path = session.getUri();
        if (path.equals("/health")) return NanoHTTPD.newFixedLengthResponse(Response.Status.OK,"application/json","{\"ok\":true}");
        if (path.equals("/") || path.isEmpty()) path = "/index.html";
        if (path.contains("..")) return NanoHTTPD.newFixedLengthResponse(Response.Status.FORBIDDEN,"text/plain","Forbidden");
        try {
            InputStream in = assets.open("public" + path);
            String type = path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".png")?"image/png":path.endsWith(".ico")?"image/x-icon":"text/html";
            return NanoHTTPD.newChunkedResponse(Response.Status.OK,type,in);
        } catch (Exception e) {
            return NanoHTTPD.newFixedLengthResponse(Response.Status.NOT_FOUND,"text/plain","Not found");
        }
    }

    @Override protected WebSocket openWebSocket(IHTTPSession handshake) {
        return new PlayerSocket(handshake);
    }

    private class PlayerSocket extends WebSocket {
        boolean isTV = false;
        int slot = -1;
        PlayerSocket(IHTTPSession handshake) { super(handshake); }
        @Override protected void onOpen() { sockets.add(this); }
        @Override protected void onClose(WebSocketFrame.CloseCode code, String reason, boolean initiatedByRemote) {
            synchronized (SpotRushServer.this) {
                sockets.remove(this);
                if (this == tv) {
                    tv = null;
                    for (int i=0;i<2;i++) { try { sendTo(players[i],new JSONObject().put("type","error").put("message","TV disconnected")); } catch (Exception ignored) {} players[i]=null;names[i]=null; }
                    phase="lobby";
                } else if (slot>=0 && players[slot]==this) {
                    players[slot]=null; broadcast();
                }
            }
        }
        @Override protected void onMessage(WebSocketFrame message) {
            try { handle(this,new JSONObject(message.getTextPayload())); }
            catch (Exception e) { Log.w("SpotRush","Bad message",e); }
        }
        @Override protected void onPong(WebSocketFrame pong) {}
        @Override protected void onException(java.io.IOException exception) { Log.w("SpotRush","Socket error",exception); }
    }

    private void sendTo(PlayerSocket socket, JSONObject data) {
        if (socket==null) return;
        try { socket.send(data.toString()); } catch (Exception ignored) {}
    }

    private JSONObject state() throws Exception {
        JSONArray users = new JSONArray();
        for (int i=0;i<2;i++) {
            if (players[i]==null) users.put(JSONObject.NULL);
            else users.put(new JSONObject().put("name",names[i]).put("connected",true));
        }
        return new JSONObject().put("type","state").put("code",code).put("players",users)
            .put("phase",phase).put("turn",turn).put("scores",new JSONArray(scores))
            .put("fills",new JSONArray(fills)).put("target",target)
            .put("winner",winner<0?JSONObject.NULL:winner).put("cursor",cursor);
    }

    private void broadcast() {
        try {
            JSONObject msg=state();
            sendTo(tv,msg);
            for (PlayerSocket p:players) sendTo(p,msg);
        } catch (Exception e) { Log.e("SpotRush","broadcast",e); }
    }

    private synchronized void handle(PlayerSocket socket, JSONObject msg) throws Exception {
        String type=msg.optString("type");
        if (type.equals("create")) {
            if (tv!=null && tv!=socket) { sendTo(socket,new JSONObject().put("type","error").put("message","TV room already active"));return; }
            tv=socket;socket.isTV=true;
            code=java.util.UUID.randomUUID().toString().substring(0,6).toUpperCase();
            for(int i=0;i<2;i++){players[i]=null;names[i]=null;fills[i]=0;scores[i]=0;lastFill[i]=0;}
            phase="lobby";winner=-1;turn=0;cursor=0;
            sendTo(socket,new JSONObject().put("type","created").put("code",code));
            broadcast();return;
        }
        if (type.equals("join")) {
            if (tv==null || !code.equalsIgnoreCase(msg.optString("code"))) { sendTo(socket,new JSONObject().put("type","error").put("message","Room not found"));return; }
            int index=-1;for(int i=0;i<2;i++)if(players[i]==null){index=i;break;}
            if(index<0){sendTo(socket,new JSONObject().put("type","error").put("message","Room full"));return;}
            String name=msg.optString("name","PLAYER").trim();
            if(name.isEmpty())name="PLAYER "+(index+1);
            if(name.length()>18)name=name.substring(0,18);
            socket.slot=index;players[index]=socket;names[index]=name;
            sendTo(socket,new JSONObject().put("type","joined").put("slot",index));broadcast();return;
        }
        if (socket==tv) {
            if(type.equals("start") && players[0]!=null && players[1]!=null) {
                phase="playing";turn=0;cursor=0;winner=-1;target=msg.optInt("target",0);
                boardSize=Math.max(1,Math.min(300,msg.optInt("boardSize",80)));
                for(int i=0;i<2;i++){fills[i]=0;scores[i]=0;lastFill[i]=0;}
                broadcast();
            } else if(type.equals("target") && phase.equals("playing")) {
                target=msg.optInt("target");cursor=0;broadcast();
            } else if(type.equals("cursor") && phase.equals("playing")) {\n                cursor=Math.max(0,Math.min(boardSize-1,msg.optInt("index",0)));\n            } else if(type.equals("correct") && phase.equals("playing") && msg.optInt("index",-1)==cursor) {
                scores[turn]++;turn=1-turn;cursor=0;broadcast();
            } else if(type.equals("restart")) {
                phase="lobby";winner=-1;for(int i=0;i<2;i++){fills[i]=0;scores[i]=0;}broadcast();
            }
            return;
        }
        if(!phase.equals("playing") || socket.slot<0 || players[socket.slot]!=socket)return;
        int slot=socket.slot;
        if(type.equals("move") && slot==turn) {
            int step=msg.optInt("step");if(step!=-1 && step!=1 && step!=-10 && step!=10)return;
            cursor=Math.max(0,Math.min(boardSize-1,cursor+step));
            sendTo(tv,new JSONObject().put("type","move").put("slot",slot).put("index",cursor));
            sendTo(socket,new JSONObject().put("type","cursor").put("index",cursor));
        } else if(type.equals("select") && slot==turn) {
            sendTo(tv,new JSONObject().put("type","select").put("slot",slot).put("index",cursor));
        } else if(type.equals("fill") && slot==1-turn) {
            long now=System.currentTimeMillis();
            if(now-lastFill[slot]<45)return;
            lastFill[slot]=now;fills[slot]=Math.min(300,fills[slot]+1);
            if(fills[slot]>=300){winner=slot;phase="finished";}
            broadcast();
        }
    }
}
