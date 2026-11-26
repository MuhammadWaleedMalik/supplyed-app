package com.supplyed.compat;

import com.android.build.api.instrumentation.AsmClassVisitorFactory;
import com.android.build.api.instrumentation.ClassContext;
import com.android.build.api.instrumentation.ClassData;
import com.android.build.api.instrumentation.InstrumentationParameters;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * Android-only compatibility patch for the precompiled React Native 0.87.1 AAR.
 * Editing WindowUtil.kt in node_modules would not affect that AAR.
 * App and dialog themes supply the bar colours and cutout mode. React Native
 * still installs the insets controller and handles system-bar icon contrast.
 */
public abstract class ReactNativeWindowVisitor
        implements AsmClassVisitorFactory<InstrumentationParameters.None> {
    static final String WINDOW_UTIL = "com/facebook/react/views/view/WindowUtilKt";

    @Override
    public boolean isInstrumentable(ClassData data) {
        return data.getClassName().equals(WINDOW_UTIL.replace('/', '.'));
    }

    @Override
    public ClassVisitor createClassVisitor(ClassContext context, ClassVisitor next) {
        return patch(next);
    }

    static ClassVisitor patch(ClassVisitor next) {
        return new ClassVisitor(Opcodes.ASM9, next) {
            private int statusColors;
            private int navigationColors;
            private int visibilityGuards;
            private int cutoutWrites;

            @Override
            public MethodVisitor visitMethod(int access, String method, String descriptor,
                    String signature, String[] exceptions) {
                MethodVisitor delegate = super.visitMethod(access, method, descriptor, signature, exceptions);
                return new MethodVisitor(Opcodes.ASM9, delegate) {
                    @Override
                    public void visitMethodInsn(int opcode, String owner, String name,
                            String desc, boolean isInterface) {
                        if (method.equals("enableEdgeToEdge") && opcode == Opcodes.INVOKEVIRTUAL
                                && owner.equals("android/view/Window") && desc.equals("(I)V")
                                && (name.equals("setStatusBarColor") || name.equals("setNavigationBarColor"))) {
                            if (name.equals("setStatusBarColor")) statusColors++;
                            else navigationColors++;
                            // The themes supply the same colours every time a window is created.
                            super.visitInsn(Opcodes.POP2);
                        } else {
                            super.visitMethodInsn(opcode, owner, name, desc, isInterface);
                        }
                    }

                    @Override
                    public void visitFieldInsn(int opcode, String owner, String name, String desc) {
                        boolean changesStatusBarVisibility =
                                method.equals("statusBarHide") || method.equals("statusBarShow");
                        if (changesStatusBarVisibility
                                && opcode == Opcodes.GETSTATIC && owner.equals(WINDOW_UTIL)
                                && name.equals("isEdgeToEdgeFeatureFlagOn") && desc.equals("Z")) {
                            visibilityGuards++;
                            // edgeToEdgeEnabled is required by this app on every API level.
                            super.visitInsn(Opcodes.ICONST_1);
                        } else if ((changesStatusBarVisibility || method.equals("enableEdgeToEdge"))
                                && opcode == Opcodes.PUTFIELD && owner.equals("android/view/WindowManager$LayoutParams")
                                && name.equals("layoutInDisplayCutoutMode") && desc.equals("I")) {
                            cutoutWrites++;
                            super.visitInsn(Opcodes.POP2);
                        } else {
                            super.visitFieldInsn(opcode, owner, name, desc);
                        }
                    }
                };
            }

            @Override
            public void visitEnd() {
                if (statusColors != 1 || navigationColors != 2 || visibilityGuards != 2 || cutoutWrites != 3) {
                    throw new IllegalStateException("React Native WindowUtil changed: review the edge-to-edge patch. "
                            + "Expected 1/2/2/3 patch sites, found " + statusColors + "/"
                            + navigationColors + "/" + visibilityGuards + "/" + cutoutWrites);
                }
                super.visitEnd();
            }
        };
    }
}
