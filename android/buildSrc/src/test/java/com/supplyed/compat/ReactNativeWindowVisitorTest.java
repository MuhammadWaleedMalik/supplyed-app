package com.supplyed.compat;

import android.view.Window;
import android.view.WindowManager.LayoutParams;
import org.junit.Test;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

import static org.junit.Assert.*;

public class ReactNativeWindowVisitorTest {
    @Test
    public void leavesBarColoursAndCutoutToWindowTheme() throws Exception {
        Class<?> patched = loadPatchedFixture();
        Window window = new Window();
        LayoutParams layout = new LayoutParams();
        layout.layoutInDisplayCutoutMode = 3;
        patched.getMethod("enableEdgeToEdge", Window.class, LayoutParams.class).invoke(null, window, layout);
        assertEquals(0, window.statusCalls);
        assertEquals(0, window.navigationCalls);
        assertEquals(3, layout.layoutInDisplayCutoutMode);
    }

    @Test
    public void statusBarVisibilityUsesInsetsWithoutChangingTheCutoutMode() throws Exception {
        Class<?> patched = loadPatchedFixture();
        LayoutParams layout = new LayoutParams();
        layout.layoutInDisplayCutoutMode = 3;
        for (boolean flag : new boolean[] {false, true}) {
            patched.getField("isEdgeToEdgeFeatureFlagOn").setBoolean(null, flag);
            assertEquals(true, patched.getMethod("statusBarHide", LayoutParams.class).invoke(null, layout));
            assertEquals(true, patched.getMethod("statusBarShow", LayoutParams.class).invoke(null, layout));
            assertEquals(3, layout.layoutInDisplayCutoutMode);
        }
    }

    @Test(expected = IllegalStateException.class)
    public void refusesChangedUpstreamBytecode() {
        ClassWriter writer = new ClassWriter(0);
        ReactNativeWindowVisitor.patch(writer).visitEnd();
    }

    private static Class<?> loadPatchedFixture() {
        ClassWriter source = new ClassWriter(ClassWriter.COMPUTE_MAXS);
        String owner = ReactNativeWindowVisitor.WINDOW_UTIL;
        source.visit(Opcodes.V17, Opcodes.ACC_PUBLIC, owner, null, "java/lang/Object", null);
        source.visitField(Opcodes.ACC_PUBLIC | Opcodes.ACC_STATIC,
                "isEdgeToEdgeFeatureFlagOn", "Z", null, null).visitEnd();
        MethodVisitor colors = source.visitMethod(Opcodes.ACC_PUBLIC | Opcodes.ACC_STATIC,
                "enableEdgeToEdge", "(Landroid/view/Window;Landroid/view/WindowManager$LayoutParams;)V", null, null);
        colors.visitCode();
        String[] setters = {"setStatusBarColor", "setNavigationBarColor", "setNavigationBarColor"};
        for (int i = 0; i < setters.length; i++) {
            colors.visitVarInsn(Opcodes.ALOAD, 0);
            colors.visitIntInsn(Opcodes.BIPUSH, 11 * (i + 1));
            colors.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "android/view/Window", setters[i], "(I)V", false);
        }
        writeLegacyCutoutMode(colors, 1, Opcodes.ICONST_1);
        colors.visitInsn(Opcodes.RETURN);
        colors.visitMaxs(0, 0);
        colors.visitEnd();
        for (String name : new String[] {"statusBarHide", "statusBarShow"}) {
            MethodVisitor visibility = source.visitMethod(Opcodes.ACC_PUBLIC | Opcodes.ACC_STATIC,
                    name, "(Landroid/view/WindowManager$LayoutParams;)Z", null, null);
            visibility.visitCode();
            writeLegacyCutoutMode(visibility, 0, name.equals("statusBarHide") ? Opcodes.ICONST_1 : Opcodes.ICONST_0);
            visibility.visitFieldInsn(Opcodes.GETSTATIC, owner, "isEdgeToEdgeFeatureFlagOn", "Z");
            visibility.visitInsn(Opcodes.IRETURN);
            visibility.visitMaxs(0, 0);
            visibility.visitEnd();
        }
        source.visitEnd();
        ClassWriter output = new ClassWriter(ClassWriter.COMPUTE_FRAMES);
        new ClassReader(source.toByteArray()).accept(ReactNativeWindowVisitor.patch(output), 0);
        byte[] bytes = output.toByteArray();
        return new ClassLoader(ReactNativeWindowVisitorTest.class.getClassLoader()) {
            Class<?> define() { return defineClass(null, bytes, 0, bytes.length); }
        }.define();
    }

    private static void writeLegacyCutoutMode(MethodVisitor method, int layoutIndex, int cutoutConstant) {
        method.visitVarInsn(Opcodes.ALOAD, layoutIndex);
        method.visitInsn(cutoutConstant);
        method.visitFieldInsn(Opcodes.PUTFIELD, "android/view/WindowManager$LayoutParams",
                "layoutInDisplayCutoutMode", "I");
    }
}
