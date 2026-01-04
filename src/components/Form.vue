<script setup>
import { ref, onMounted } from 'vue';
import { bitable } from '@lark-base-open/js-sdk';
import { getExchangeRate } from '../utils/exchange-api.js';
import { CURRENCY } from '../utils/currency-const.js';

// 状态管理
const loading = ref(false);
const transforming = ref(false);
const error = ref(null);

// 货币字段相关
const currencyFieldMetaList = ref([]);
const selectedFieldId = ref('');
const selectedCurrency = ref('');

// 初始化
onMounted(async () => {
  console.log('=== 货币转换插件初始化 ===');
  try {
    await loadCurrencyFields();
    console.log('初始化完成');
  } catch (err) {
    console.error('初始化失败:', err);
    error.value = err.message;
  }
});

// 加载所有货币字段
const loadCurrencyFields = async () => {
  loading.value = true;
  error.value = null;

  try {
    console.log('开始加载货币字段...');
    const table = await bitable.base.getActiveTable();
    console.log('获取到table:', table);

    // 获取所有字段元数据
    const fieldMetaList = await table.getFieldMetaList();
    console.log('所有字段:', fieldMetaList);
    console.log('========== 所有字段详情 ==========');
    fieldMetaList.forEach(field => {
      console.log(`字段名: ${field.name}, 类型: ${field.type} (${typeof field.type}), ID: ${field.id}`);
    });
    console.log('==================================');

    // 先显示所有字段让用户选择，不限制类型
    // 这样用户可以看到所有字段并手动选择
    console.log('显示所有字段供用户选择');
    currencyFieldMetaList.value = fieldMetaList;

    if (fieldMetaList.length > 0) {
      selectedFieldId.value = fieldMetaList[0].id;
      console.log('默认选择第一个字段:', fieldMetaList[0]);
    }
  } catch (err) {
    console.error('加载货币字段失败:', err);
    error.value = '加载货币字段失败: ' + err.message;
  } finally {
    loading.value = false;
  }
};

// 执行货币转换
const handleTransform = async () => {
  // 验证输入
  if (!selectedFieldId.value) {
    alert('请选择要转换的货币字段');
    return;
  }

  if (!selectedCurrency.value) {
    alert('请选择目标货币类型');
    return;
  }

  transforming.value = true;

  try {
    const table = await bitable.base.getActiveTable();

    // 获取选中的字段信息
    const fieldMeta = currencyFieldMetaList.value.find(f => f.id === selectedFieldId.value);
    console.log('选中的字段信息:', fieldMeta);

    // 检查字段类型 - 根据之前的日志，附件是17，我们需要找到货币字段的真实类型
    // 让我们尝试调用 getCurrencyCode 方法，如果字段不是货币类型会报错
    const field = await table.getField(selectedFieldId.value);

    // 验证是否是货币字段
    let currentCurrency;
    try {
      currentCurrency = await field.getCurrencyCode();
      console.log('当前货币类型:', currentCurrency);
    } catch (err) {
      console.error('获取货币类型失败:', err);
      throw new Error(`选中的字段"${fieldMeta.name}"不是货币字段！请选择类型为Currency的字段。\n\n提示：从字段列表看，类型${fieldMeta.type}不是货币字段类型。`);
    }

    // 检查是否已经是目标货币
    if (currentCurrency === selectedCurrency.value) {
      alert(`当前字段已经是 ${selectedCurrency.value} 货币类型，无需转换`);
      return;
    }

    // 获取汇率
    console.log(`正在获取汇率: ${currentCurrency} -> ${selectedCurrency.value}`);
    const rate = await getExchangeRate(currentCurrency, selectedCurrency.value);

    if (!rate) {
      throw new Error('无法获取汇率，请检查网络连接');
    }

    console.log(`汇率: ${currentCurrency} -> ${selectedCurrency.value} = ${rate}`);

    // 获取所有记录ID
    const recordIdList = await table.getRecordIdList();
    console.log(`需要转换 ${recordIdList.length} 条记录`);

    // 批量转换货币值
    let successCount = 0;
    for (const recordId of recordIdList) {
      try {
        // 获取当前货币值
        const currentValue = await field.getValue(recordId);

        // 计算新值
        const newValue = currentValue * rate;

        // 设置新值
        await field.setValue(recordId, newValue);

        successCount++;
      } catch (error) {
        console.error(`转换记录 ${recordId} 失败:`, error);
      }
    }

    // 设置新的货币类型
    await field.setCurrencyCode(selectedCurrency.value);

    alert(`✅ 转换成功！\n\n从 ${currentCurrency} 转换到 ${selectedCurrency.value}\n汇率: ${rate}\n成功处理 ${successCount} 条记录`);

  } catch (error) {
    console.error('货币转换失败:', error);
    alert(`❌ 转换失败：${error.message}`);
  } finally {
    transforming.value = false;
  }
};
</script>

<template>
  <div class="container">
    <!-- 错误提示 -->
    <el-alert
      v-if="error"
      type="error"
      :title="error"
      :closable="false"
      style="margin-bottom: 1rem"
    />

    <!-- 标题区域 -->
    <el-card class="card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>💱 货币转换插件</span>
        </div>
      </template>

      <div class="intro-text">
        <p>将多维表格中的货币字段从一种货币类型转换为另一种货币类型，使用实时汇率自动计算。</p>
      </div>
    </el-card>

    <!-- 配置区域 -->
    <el-card class="card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>⚙️ 转换配置</span>
        </div>
      </template>

      <el-form label-position="top" v-loading="loading">
        <!-- 选择货币字段 -->
        <el-form-item label="1. 选择要转换的货币字段">
          <el-select
            v-model="selectedFieldId"
            placeholder="请选择货币字段"
            style="width: 100%"
            :disabled="currencyFieldMetaList.length === 0"
          >
            <el-option
              v-for="meta in currencyFieldMetaList"
              :key="meta.id"
              :label="`${meta.name} (类型: ${meta.type})`"
              :value="meta.id"
            />
          </el-select>
          <div v-if="currencyFieldMetaList.length > 0" class="info-text">
            💡 提示：请选择类型为货币(Currency)的字段。从当前字段列表来看，如果看不到货币字段，请先在表格中创建一个货币类型的字段。
          </div>
        </el-form-item>

        <!-- 选择目标货币 -->
        <el-form-item label="2. 选择目标货币类型">
          <el-select
            v-model="selectedCurrency"
            placeholder="请选择目标货币"
            style="width: 100%"
            filterable
          >
            <el-option
              v-for="currency in CURRENCY"
              :key="currency.value"
              :label="currency.label"
              :value="currency.value"
            />
          </el-select>
        </el-form-item>

        <!-- 转换按钮 -->
        <el-form-item>
          <el-button
            type="primary"
            size="large"
            @click="handleTransform"
            :loading="transforming"
            :disabled="!selectedFieldId || !selectedCurrency"
            style="width: 100%"
          >
            {{ transforming ? '正在转换中...' : '🚀 开始转换' }}
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 使用说明 -->
    <el-card class="card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>📖 使用说明</span>
        </div>
      </template>

      <div class="instruction-list">
        <h3>使用步骤：</h3>
        <ol>
          <li>在多维表格中创建一个<strong>货币类型字段</strong></li>
          <li>在货币字段中添加一些数据（如美元、人民币等）</li>
          <li>在上方下拉框中选择要转换的货币字段</li>
          <li>选择要转换成的目标货币类型</li>
          <li>点击"开始转换"按钮，系统将自动获取实时汇率并转换所有记录</li>
        </ol>

        <h3>支持的货币：</h3>
        <p>
          人民币(CNY)、美元(USD)、欧元(EUR)、日元(JPY)、英镑(GBP)、
          港币(HKD)、加元(CAD)、澳元(AUD)、瑞士法郎(CHF)、新加坡元(SGD)
        </p>

        <h3>注意事项：</h3>
        <ul>
          <li>汇率数据来自 exchangerate-api.com，为实时汇率</li>
          <li>转换过程会修改原始数据，建议先备份数据</li>
          <li>转换时请确保网络连接正常</li>
          <li>批量转换大量数据时可能需要一些时间，请耐心等待</li>
        </ul>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.container {
  padding: 1rem;
}

.card {
  margin-bottom: 1rem;
}

.card-header {
  font-size: 18px;
  font-weight: 600;
  display: flex;
  align-items: center;
}

.intro-text {
  font-size: 14px;
  color: #606266;
  line-height: 1.6;
}

.warning-text {
  margin-top: 8px;
  padding: 8px 12px;
  background-color: #fff7e6;
  border: 1px solid #ffd591;
  border-radius: 4px;
  color: #fa8c16;
  font-size: 13px;
}

.info-text {
  margin-top: 8px;
  padding: 8px 12px;
  background-color: #e6f7ff;
  border: 1px solid #91d5ff;
  border-radius: 4px;
  color: #1890ff;
  font-size: 13px;
}

.instruction-list {
  font-size: 14px;
  line-height: 1.8;
}

.instruction-list h3 {
  font-size: 16px;
  font-weight: 600;
  margin-top: 16px;
  margin-bottom: 8px;
  color: #303133;
}

.instruction-list ol,
.instruction-list ul {
  margin: 8px 0;
  padding-left: 20px;
}

.instruction-list li {
  margin: 4px 0;
}

.instruction-list strong {
  color: #409eff;
  font-weight: 600;
}

:deep(.el-form-item__label) {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}
</style>

