package com.spotrush.tv;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SpotRushLocalPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
