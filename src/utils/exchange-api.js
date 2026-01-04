// 汇率API接口

/**
 * 获取实时汇率
 * @param {string} base - 基础货币代码 (如 'USD', 'CNY')
 * @param {string} target - 目标货币代码 (如 'EUR', 'JPY')
 * @returns {Promise<number>} 汇率值
 */
export async function getExchangeRate(base, target) {
  try {
    const response = await fetch(`https://api.exchangerate-api.com/v4/latest/${base}`);
    const data = await response.json();
    const rate = data.rates[target];

    if (!rate) {
      throw new Error(`Exchange rate not found for target currency: ${target}`);
    }

    return rate;
  } catch (error) {
    console.error(`Error fetching exchange rate: ${error.message}`);
    throw error;
  }
}
