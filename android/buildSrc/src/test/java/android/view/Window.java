package android.view;

/** Records whether transformed bytecode invokes legacy platform setters. */
public final class Window {
    public int statusCalls;
    public int navigationCalls;
    public int statusColor;
    public int navigationColor;

    public void setStatusBarColor(int color) {
        statusCalls++;
        statusColor = color;
    }

    public void setNavigationBarColor(int color) {
        navigationCalls++;
        navigationColor = color;
    }
}
