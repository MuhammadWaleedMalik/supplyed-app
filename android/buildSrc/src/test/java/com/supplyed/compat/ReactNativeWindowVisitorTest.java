package com.supplyed.compat;

import android.os.Build;
import android.view.Window;
import org.junit.Test;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

import static org.junit.Assert.*;

public class ReactNativeWindowVisitorTest {
    @Test
    public void preservesLegacyColorsAndFeatureFlagBeforeAndroid15() throws Exception {
        Class<?> patched = loadPatchedFixture();
        for (int sdk : new int[] {24, 28, 29, 30, 34}) {
            Build.VERSION.SDK_INT = sdk;
            Window window = new Window();
            patched.getMethod("enableEdgeToEdge", Window.class).invoke(null, window);
            assertEquals(1, window.statusCalls);
            assertEquals(2, window.navigationCalls);
            assertEquals(11, window.statusColor);
            assertEquals(33, window.navigationColor);
            for (boolean flag : new boolean[] {false, true}) {
                patched.getField("isEdgeToEdgeFeatureFlagOn").setBoolean(null, flag);
                assertEquals(flag, patched.getMethod("statusBarHide").invoke(null));
                assertEquals(flag, patched.getMethod("statusBarShow").invoke(null));
            }
        }
    }

    @Test
    public void skipsDeprecatedColorCallsAndUsesInsetsOnAndroid15AndLater() throws Exception {
        Class<?> patched = loadPatchedFixture();
        for (int sdk : new int[] {35, 36, 37}) {
            Build.VERSION.SDK_INT = sdk;
            Window window = new Window();
            patched.getMethod("enableEdgeToEdge", Window.class).invoke(null, window);
            assertEquals(0, window.statusCalls);
            assertEquals(0, window.navigationCalls);
            for (boolean flag : new boolean[] {false, true}) {
                patched.getField("isEdgeToEdgeFeatureFlagOn").setBoolean(null, flag);
                assertEquals(true, patched.getMethod("statusBarHide").invoke(null));
                assertEquals(true, patched.getMethod("statusBarShow").invoke(null));
            }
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
                "enableEdgeToEdge", "(Landroid/view/Window;)V", null, null);
        colors.visitCode();
        String[] setters = {"setStatusBarColor", "setNavigationBarColor", "setNavigationBarColor"};
        for (int i = 0; i < setters.length; i++) {
            colors.visitVarInsn(Opcodes.ALOAD, 0);
            colors.visitIntInsn(Opcodes.BIPUSH, 11 * (i + 1));
            colors.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "android/view/Window", setters[i], "(I)V", false);
        }
        colors.visitInsn(Opcodes.RETURN);
        colors.visitMaxs(0, 0);
        colors.visitEnd();
        for (String name : new String[] {"statusBarHide", "statusBarShow"}) {
            MethodVisitor visibility = source.visitMethod(Opcodes.ACC_PUBLIC | Opcodes.ACC_STATIC,
                    name, "()Z", null, null);
            visibility.visitCode();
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
}
