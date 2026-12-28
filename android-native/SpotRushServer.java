package com.spotrush.tv;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.Log;
import fi.iki.elonen.NanoHTTPD;
import org.java_websocket.WebSocket;
import org.java_websocket.handshake.ClientHandshake;
import org.java_websocket.server.WebSocketServer;
import java.net.InetSocketAddress;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.NetworkInterface;
import java.util.Collections;
import java.net.ServerSocket;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

public class SpotRushServer extends NanoHTTPD {
    private final AssetManager assets;
    private final int listenPort;
    private final int wsPort;
    private final WebSocketServer websocketServer;
    public int port() { return listenPort; }
    public int websocketPort() { return wsPort; }
    private static int availablePort() throws java.io.IOException {
        try (ServerSocket socket = new ServerSocket(0)) { return socket.getLocalPort(); }
    }
    private final CopyOnWriteArrayList<PlayerSocket> sockets = new CopyOnWriteArrayList<>();
    private PlayerSocket tv;
    private final PlayerSocket[] players = new PlayerSocket[2];
    private final String[] names = new String[2];
    private final int[] fills = new int[2];
    private final int[] scores = new int[2];
    private final long[] lastFill = new long[2];
    private String code = "";
    private String phase = "lobby", screen = "pair";
    private int turn = 0, cursor = 0, boardSize = 80, target = 0, winner = -1;

    public SpotRushServer(Context context) throws java.io.IOException {
        this(context, availablePort());
    }

    private SpotRushServer(Context context, int port) throws java.io.IOException {
        super(port);
        listenPort = port;
        wsPort = availablePort();
        websocketServer = new WebSocketServer(new InetSocketAddress("0.0.0.0", wsPort)) {
            @Override public void onOpen(WebSocket conn, ClientHandshake handshake) { sockets.add(new PlayerSocket(conn)); }
            @Override public void onClose(WebSocket conn, int code, String reason, boolean remote) { disconnect(conn); }
            @Override public void onMessage(WebSocket conn, String message) { receive(conn,message); }
            @Override public void onError(WebSocket conn, Exception ex) { Log.e("SpotRush", "WebSocket error", ex); }
            @Override public void onStart() { ready=true; Log.i("SpotRush", "WebSocket ready on " + wsPort); }
        };
        assets = context.getAssets();
        // Fail early rather than show a QR code pointing at a broken page.
        try (InputStream test = assets.open("public/index.html")) {
            if (test.read() < 0) throw new java.io.IOException("Phone controller page is empty");
        }
        start(NanoHTTPD.SOCKET_READ_TIMEOUT, false);
        websocketServer.start();
        // Mzansi Trivia pattern: wait until WebSocket listener is really ready.
        long deadline=System.currentTimeMillis()+5000;
        while (!websocketServerReady() && System.currentTimeMillis()<deadline) {
            try { Thread.sleep(50); } catch (InterruptedException ignored) {}
        }
        if (!websocketServerReady()) { stop(); throw new java.io.IOException("WebSocket listener failed to start"); }
        Log.i("SpotRush", "Local phone server listening HTTP " + port + " WS " + wsPort);
    }

    public static String localIp() {
        try {
            List<NetworkInterface> interfaces = Collections.list(NetworkInterface.getNetworkInterfaces());
            interfaces.sort(Comparator.comparingInt(iface -> {
                if (iface.getName().equals("wlan0")) return 0;
                if (iface.getName().equals("eth0")) return 1;
                return 2;
            }));
            for (NetworkInterface iface : interfaces) {
                String name = iface.getName().toLowerCase(java.util.Locale.ROOT);
                // Wi-Fi Direct, hotspot, VPN and virtual interfaces aren't reachable
                // by other phones on the TV's ordinary home Wi-Fi.
                if (!iface.isUp() || iface.isLoopback() ||
                    name.startsWith("p2p") || name.startsWith("ap") ||
                    name.startsWith("tun") || name.startsWith("tap") ||
                    name.startsWith("veth") || name.startsWith("docker")) continue;
                for (java.net.InetAddress address : Collections.list(iface.getInetAddresses())) {
                    if (address instanceof Inet4Address && address.isSiteLocalAddress() &&
                        !address.isLoopbackAddress() &&
                        !address.getHostAddress().startsWith("192.168.49.")) {
                        Log.i("SpotRush", "Selected LAN address " + iface.getName() + ": " + address.getHostAddress());
                        return address.getHostAddress();
                    }
                }
            }
        } catch (Exception e) { Log.e("SpotRush", "Could not resolve LAN IP", e); }
        return null;
    }

    private volatile boolean ready=false;
    private boolean websocketServerReady() { return ready; }
    @Override public Response serve(IHTTPSession session) {
        String path = session.getUri();
        if (path.equals("/health")) return NanoHTTPD.newFixedLengthResponse(Response.Status.OK,"application/json","{\"ok\":true,\"websocket\":" + ready + ",\"wsPort\":" + wsPort + "}");
        if (path.equals("/") || path.isEmpty()) path = "/index.html";
        if (path.contains("..")) return NanoHTTPD.newFixedLengthResponse(Response.Status.FORBIDDEN,"text/plain","Forbidden");
        try {
            InputStream in = assets.open("public" + path);
            if (path.equals("/index.html")) {
                byte[] bytes=new byte[in.available()];
                int total=0,read;
                while(total<bytes.length && (read=in.read(bytes,total,bytes.length-total))>0)total+=read;
                in.close();
                String html=new String(bytes,0,total,java.nio.charset.StandardCharsets.UTF_8);
                html=html.replace("</head>", "<script>window.__SPOT_RUSH_WS_PORT__=" + wsPort + ";</script></head>");
                return NanoHTTPD.newFixedLengthResponse(Response.Status.OK,"text/html; charset=utf-8",html);
            }
            String type = path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".png")?"image/png":path.endsWith(".ico")?"image/x-icon":"text/html";
            return NanoHTTPD.newChunkedResponse(Response.Status.OK,type,in);
        } catch (Exception e) {
            Log.e("SpotRush", "Phone HTTP asset missing: " + path, e);
            return NanoHTTPD.newFixedLengthResponse(Response.Status.NOT_FOUND,"text/plain","Not found: " + path);
        }
    }

    private class PlayerSocket {
        final WebSocket connection;
        boolean isTV = false;
        int slot = -1;
        PlayerSocket(WebSocket connection) { this.connection=connection; }
    }

    private PlayerSocket find(WebSocket conn) {
        for(PlayerSocket p:sockets)if(p.connection==conn)return p;
        return null;
    }
    private void receive(WebSocket conn,String message) {
        try {
            PlayerSocket player=find(conn);
            if(player!=null)handle(player,new JSONObject(message));
        } catch (Exception e) { Log.w("SpotRush","Bad message",e); }
    }
    private void disconnect(WebSocket conn) {
        synchronized(this) {
            PlayerSocket player=find(conn);
            if(player==null)return;
            sockets.remove(player);
            if(player==tv) {
                tv=null;
                for(int i=0;i<2;i++) {
                    try {sendTo(players[i],new JSONObject().put("type","error").put("message","TV disconnected"));} catch(Exception ignored){}
                    players[i]=null;names[i]=null;
                }
                phase="lobby";
            } else if(player.slot>=0 && players[player.slot]==player) {
                players[player.slot]=null;
                broadcast();
            }
        }
    }
    private void sendTo(PlayerSocket socket,JSONObject data) {
        if(socket==null)return;
        try {if(socket.connection.isOpen())socket.connection.send(data.toString());}catch(Exception ignored){}
    }

    private JSONObject state() throws Exception {
        JSONArray users = new JSONArray();
        for (int i=0;i<2;i++) {
            if (players[i]==null) users.put(JSONObject.NULL);
            else users.put(new JSONObject().put("name",names[i]).put("connected",true));
        }
        return new JSONObject().put("type","state").put("code",code).put("players",users)
            .put("screen",screen).put("phase",phase).put("turn",turn).put("scores",new JSONArray(scores))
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
            if (tv==null) { sendTo(socket,new JSONObject().put("type","error").put("message","Open Phone Controllers on the TV first"));return; }
            int index=-1;for(int i=0;i<2;i++)if(players[i]==null){index=i;break;}
            if(index<0){sendTo(socket,new JSONObject().put("type","error").put("message","Two players are already connected"));return;}
            String name=msg.optString("name","PLAYER").trim();
            if(name.isEmpty())name="PLAYER "+(index+1);
            if(name.length()>18)name=name.substring(0,18);
            socket.slot=index;players[index]=socket;names[index]=name;
            sendTo(socket,new JSONObject().put("type","joined").put("slot",index));broadcast();return;
        }
        if (socket==tv) {
            if(type.equals("screen")) { screen=msg.optString("screen"); broadcast(); } else if(type.equals("pause") && phase.equals("playing")) {phase="paused";broadcast();} else if(type.equals("resume") && phase.equals("paused")) {phase="playing";broadcast();} else if(type.equals("start") && players[0]!=null && players[1]!=null) {
                phase="playing";turn=0;cursor=0;winner=-1;target=msg.optInt("target",0);
                boardSize=Math.max(1,Math.min(300,msg.optInt("boardSize",80)));
                for(int i=0;i<2;i++){fills[i]=0;scores[i]=0;lastFill[i]=0;}
                broadcast();
            } else if(type.equals("target") && phase.equals("playing")) {
                target=msg.optInt("target");cursor=0;broadcast();
            } else if(type.equals("cursor") && phase.equals("playing")) {
                cursor=Math.max(0,Math.min(boardSize-1,msg.optInt("index",0)));
            } else if(type.equals("correct") && phase.equals("playing") && msg.optInt("index",-1)==cursor) {
                scores[turn]++;turn=1-turn;cursor=0;broadcast();
            } else if(type.equals("restart")) {
                phase="lobby";winner=-1;for(int i=0;i<2;i++){fills[i]=0;scores[i]=0;}broadcast();
            }
            return;
        }
        if(socket.slot<0 || players[socket.slot]!=socket)return;
        if(type.equals("menu")) {sendTo(tv,new JSONObject().put("type","menu").put("action",msg.optString("action")).put("key",msg.optString("key")));return;}
        if(!phase.equals("playing"))return;
        int slot=socket.slot;
        if(type.equals("move") && slot==turn) {
            String direction=msg.optString("direction");
            if(!direction.equals("up")&&!direction.equals("down")&&!direction.equals("left")&&!direction.equals("right"))return;
            // TV knows the scattered items' actual coordinates, so it chooses
            // the closest visible item in the requested direction.
            sendTo(tv,new JSONObject().put("type","move").put("slot",slot).put("direction",direction));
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
