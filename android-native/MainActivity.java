package com.spotrush.tv;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent event) {
        if(event.getKeyCode()==android.view.KeyEvent.KEYCODE_BACK){
            if(event.getAction()==android.view.KeyEvent.ACTION_UP) getBridge().getWebView().evaluateJavascript("window.dispatchEvent(new Event('spotrush-back'))",null);
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
    @Override public void onBackPressed() {
        getBridge().getWebView().evaluateJavascript("window.dispatchEvent(new Event('spotrush-back'))",null);
    }
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SpotRushLocalPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
